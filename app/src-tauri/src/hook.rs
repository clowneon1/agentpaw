//! The hook relay: `agentpaw.exe hook --source claude-code`.
//!
//! Claude Code runs this for each hook event. It reads the hook JSON from stdin, keeps only
//! the event type, session id, project folder name, tool name and, for file and web tools, the
//! file's name or the web host, and sends one Pet Bridge Protocol event to the running pet.
//! It never forwards paths, commands, file contents, tool output, prompts or messages. It fails open: any problem, including no pet running, exits 0 without output.
//!
//! It replaces the Node script the first version used, so users don't need Node installed.

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

/// Each network step (connect, write, read) gives up after this long.
const STEP_TIMEOUT: Duration = Duration::from_millis(80);
/// Hook input larger than this is cut off. Real hook input is far smaller.
const MAX_INPUT: u64 = 64 * 1024;
const MAX_PROJECT: usize = 64;

/// Maps a Claude Code hook name to the protocol event. None for hooks we don't use.
fn event_name(hook_event: &str) -> Option<&'static str> {
    Some(match hook_event {
        "SessionStart" => "session.start",
        "UserPromptSubmit" => "prompt.submit",
        "PreToolUse" => "tool.start",
        "PostToolUse" => "tool.end",
        "Notification" => "wait.input",
        "Stop" => "task.end",
        "SessionEnd" => "session.end",
        _ => return None,
    })
}

/// Last folder name of the working directory only. Never the full path.
pub fn project_name(cwd: &str) -> String {
    let trimmed = cwd.trim_end_matches(['\\', '/']);
    let last = trimmed.rsplit(['\\', '/']).next().unwrap_or("");
    last.chars().take(MAX_PROJECT).collect()
}

/// What a tool works on, for the pet's bubble: a file's name (never its folder or contents)
/// or a web page's host. None for every other tool, including shell commands and searches.
pub fn tool_target(tool: &str, input: Option<&Value>) -> Option<String> {
    let text = |key: &str| input?.get(key)?.as_str().filter(|s| !s.is_empty());
    let found = match tool {
        "Read" | "Edit" | "MultiEdit" | "Write" => project_name(text("file_path")?),
        "NotebookEdit" => project_name(text("notebook_path")?),
        "WebFetch" => url_host(text("url")?)?,
        _ => return None,
    };
    (!found.is_empty()).then_some(found)
}

/// The host of a URL, without user, password, port or path.
fn url_host(url: &str) -> Option<String> {
    let rest = url.split_once("://")?.1;
    let authority = rest.split(['/', '?', '#']).next()?;
    let host = authority.rsplit('@').next()?.split(':').next()?;
    let ok = !host.is_empty() && host.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-');
    ok.then(|| host.chars().take(MAX_PROJECT).collect())
}

/// Builds the protocol event from a hook's JSON. None if the hook is not one we use, or
/// has no session.
pub fn map_event(hook: &Value, source: &str, ts: &str) -> Option<Value> {
    let event = event_name(hook.get("hook_event_name")?.as_str()?)?;
    let session = match hook.get("session_id")? {
        Value::String(s) if !s.is_empty() => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => return None,
    };
    let mut pbp = json!({
        "v": "0.1",
        "source": source,
        "session": session,
        "event": event,
        "ts": ts,
    });
    if let Some(cwd) = hook.get("cwd").and_then(Value::as_str) {
        let project = project_name(cwd);
        if !project.is_empty() {
            pbp["project"] = json!(project);
        }
    }
    if matches!(event, "tool.start" | "tool.end") {
        if let Some(tool) = hook.get("tool_name").and_then(Value::as_str).filter(|t| !t.is_empty()) {
            pbp["tool"] = json!(tool);
            if let Some(target) = tool_target(tool, hook.get("tool_input")) {
                pbp["target"] = json!(target);
            }
        }
    }
    if event == "task.end" {
        pbp["status"] = json!("ok");
    }
    Some(pbp)
}

/// UTC time as `2026-12-08T10:00:00Z`, from seconds since 1970.
pub fn iso_utc(unix_secs: u64) -> String {
    let days = (unix_secs / 86_400) as i64;
    let rem = unix_secs % 86_400;
    // Civil date from day count (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

/// Port and token the running pet wrote to the app folder. None if it isn't running.
pub fn read_discovery(dir: &Path) -> Option<(u16, String)> {
    let info: Value = serde_json::from_str(&std::fs::read_to_string(dir.join("bridge.json")).ok()?).ok()?;
    let port = u16::try_from(info.get("port")?.as_u64()?).ok()?;
    let token = std::fs::read_to_string(dir.join("token")).ok()?.trim().to_string();
    (token.len() == 64).then_some((port, token))
}

/// POSTs one event to the pet on 127.0.0.1. True only if the pet answers 202.
pub fn send(port: u16, token: &str, body: &str) -> bool {
    post(port, token, "/v1/event", body, STEP_TIMEOUT)
}

/// POSTs `body` to `path` on the pet. True only if the pet answers 202.
fn post(port: u16, token: &str, path: &str, body: &str, step: Duration) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, step) else {
        return false;
    };
    let _ = stream.set_write_timeout(Some(step));
    let _ = stream.set_read_timeout(Some(step));
    let request = format!(
        "POST {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {token}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut reply = [0u8; 32];
    let n = stream.read(&mut reply).unwrap_or(0);
    reply[..n].starts_with(b"HTTP/1.1 202") || reply[..n].starts_with(b"HTTP/1.0 202")
}

/// Full relay: hook JSON in, event out. Returns true if the pet took it.
pub fn relay(hook_text: &str, source: &str, dir: &Path, now_secs: u64) -> bool {
    let Ok(hook) = serde_json::from_str::<Value>(hook_text) else {
        return false;
    };
    let Some(pbp) = map_event(&hook, source, &iso_utc(now_secs)) else {
        return false;
    };
    let Some((port, token)) = read_discovery(dir) else {
        return false;
    };
    send(port, &token, &pbp.to_string())
}

/// The value after `--name`, if any.
pub fn hatch_name(args: &[String]) -> Option<String> {
    let at = args.iter().position(|a| a == "--name")?;
    args.get(at + 1).map(|n| n.trim().to_string()).filter(|n| !n.is_empty())
}

/// The project a hatch command names: the first argument that isn't a flag or the value of
/// `--name`, else the folder it runs in.
pub fn hatch_project(args: &[String], cwd: &str) -> String {
    let name_at = args.iter().position(|a| a == "--name").map(|i| i + 1);
    let named = args.iter().enumerate().find(|(i, a)| !a.starts_with("--") && Some(*i) != name_at);
    match named {
        Some((_, project)) => project.trim().chars().take(MAX_PROJECT).collect(),
        None => project_name(cwd),
    }
}

/// Asks the running pet to hatch (or release) a project's pet. True if it agreed.
pub fn request_hatch(dir: &Path, project: &str, hatch: bool, name: Option<&str>) -> bool {
    let Some((port, token)) = read_discovery(dir) else {
        return false;
    };
    let mut body = json!({ "project": project, "hatch": hatch });
    if let Some(name) = name {
        body["name"] = json!(name);
    }
    let body = body.to_string();
    post(port, &token, "/v1/hatch", &body, Duration::from_secs(2))
}

/// Entry point for `agentpaw.exe hatch [project] [--name Mochi]` and `agentpaw.exe release [project]`.
/// With no project, uses the current folder's name, the same name the hooks send.
/// Returns 0 if the pet agreed, 1 otherwise (for example, the pet isn't running).
pub fn run_hatch(args: &[String], hatch: bool) -> i32 {
    let cwd = std::env::current_dir().map(|d| d.display().to_string()).unwrap_or_default();
    let project = hatch_project(args, &cwd);
    let name = hatch_name(args);
    let done = !project.is_empty()
        && crate::bridge::app_dir().is_ok_and(|dir| request_hatch(&dir, &project, hatch, name.as_deref()));
    let verb = if hatch { "hatch" } else { "release" };
    if done {
        println!("agentpaw: asked the pet to {verb} {project}");
        0
    } else {
        eprintln!("agentpaw: could not {verb} a pet for '{project}'. Is agentpaw running?");
        1
    }
}

/// Entry point for `agentpaw.exe hook ...`. Always returns 0: a hook must never block or
/// fail the agent.
pub fn run(args: &[String]) -> i32 {
    let source = args
        .iter()
        .position(|a| a == "--source")
        .and_then(|i| args.get(i + 1))
        .map_or("claude-code", String::as_str)
        .to_string();
    let mut input = String::new();
    if std::io::stdin().take(MAX_INPUT).read_to_string(&mut input).is_ok() {
        if let (Ok(dir), Ok(now)) = (crate::bridge::app_dir(), SystemTime::now().duration_since(UNIX_EPOCH)) {
            relay(&input, &source, &dir, now.as_secs());
        }
    }
    0
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::thread;

    const TS: &str = "2026-12-08T10:00:00Z";

    fn hook(event: &str, extra: Value) -> Value {
        let mut v = json!({"hook_event_name": event, "session_id": "s1", "cwd": "D:\\xwork\\projects\\app"});
        for (k, val) in extra.as_object().unwrap() {
            v[k] = val.clone();
        }
        v
    }

    #[test]
    fn hooks_map_to_protocol_events() {
        let cases = [
            ("SessionStart", "session.start"),
            ("UserPromptSubmit", "prompt.submit"),
            ("PreToolUse", "tool.start"),
            ("PostToolUse", "tool.end"),
            ("Notification", "wait.input"),
            ("Stop", "task.end"),
            ("SessionEnd", "session.end"),
        ];
        for (hook_name, pbp) in cases {
            let out = map_event(&hook(hook_name, json!({})), "claude-code", TS).unwrap();
            assert_eq!(out["event"], pbp, "{hook_name}");
        }
    }

    #[test]
    fn unknown_hooks_and_missing_sessions_are_dropped() {
        assert!(map_event(&hook("PreCompact", json!({})), "claude-code", TS).is_none());
        let no_session = json!({"hook_event_name": "Stop"});
        assert!(map_event(&no_session, "claude-code", TS).is_none());
        let empty_session = hook("Stop", json!({"session_id": ""}));
        assert!(map_event(&empty_session, "claude-code", TS).is_none());
    }

    #[test]
    fn only_the_project_name_and_tool_name_are_kept() {
        let input = hook(
            "PreToolUse",
            json!({
                "tool_name": "Bash",
                "tool_input": {"command": "rm secret"},
                "prompt": "private words",
                "message": "private message",
            }),
        );
        let out = map_event(&input, "claude-code", TS).unwrap();
        let text = out.to_string();
        assert!(!text.contains("private") && !text.contains("secret"), "{text}");
        assert_eq!(out["project"], "app");
        assert_eq!(out["tool"], "Bash");
        assert_eq!(out["v"], "0.1");
        assert_eq!(out["ts"], TS);
        assert!(out.get("target").is_none(), "shell commands get no target");
    }

    #[test]
    fn file_tools_send_only_the_file_name() {
        let edit = hook(
            "PreToolUse",
            json!({
                "tool_name": "Edit",
                "tool_input": {"file_path": "D:\\secret-client\\src\\App.tsx", "old_string": "private", "new_string": "words"},
            }),
        );
        let out = map_event(&edit, "claude-code", TS).unwrap();
        assert_eq!(out["target"], "App.tsx");
        let text = out.to_string();
        assert!(!text.contains("secret-client") && !text.contains("private"), "{text}");

        let note = hook("PostToolUse", json!({"tool_name": "NotebookEdit", "tool_input": {"notebook_path": "/a/b/n.ipynb"}}));
        assert_eq!(map_event(&note, "claude-code", TS).unwrap()["target"], "n.ipynb");
        let grep = hook("PreToolUse", json!({"tool_name": "Grep", "tool_input": {"pattern": "password"}}));
        assert!(map_event(&grep, "claude-code", TS).unwrap().get("target").is_none());
    }

    #[test]
    fn web_fetch_sends_only_the_host() {
        let cases = [
            ("https://docs.rs/serde/latest?q=1", Some("docs.rs")),
            ("https://user:pass@example.com:8080/path", Some("example.com")),
            ("not a url", None),
        ];
        for (url, want) in cases {
            let ev = hook("PreToolUse", json!({"tool_name": "WebFetch", "tool_input": {"url": url}}));
            let out = map_event(&ev, "claude-code", TS).unwrap();
            assert_eq!(out.get("target").and_then(Value::as_str), want, "{url}");
            assert!(!out.to_string().contains("pass"), "{url}");
        }
    }

    #[test]
    fn notification_never_forwards_its_message() {
        let out = map_event(&hook("Notification", json!({"message": "x"})), "claude-code", TS).unwrap();
        assert!(out.get("message").is_none());
        assert!(out.get("tool").is_none());
    }

    #[test]
    fn task_end_says_ok_and_tool_is_only_for_tool_events() {
        let stop = map_event(&hook("Stop", json!({"tool_name": "Bash"})), "claude-code", TS).unwrap();
        assert_eq!(stop["status"], "ok");
        assert!(stop.get("tool").is_none());
    }

    #[test]
    fn project_is_the_last_folder_for_windows_and_posix_paths() {
        assert_eq!(project_name("D:\\xwork\\projects\\desktop-pet\\"), "desktop-pet");
        assert_eq!(project_name("/home/me/app"), "app");
        assert_eq!(project_name("/"), "");
        assert_eq!(project_name(&"x".repeat(100)).len(), MAX_PROJECT);
    }

    #[test]
    fn iso_time_is_utc_and_matches_known_instants() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(iso_utc(1_000_000_000), "2001-09-09T01:46:40Z");
        assert_eq!(iso_utc(1_796_724_000), "2026-12-08T10:00:00Z");
    }

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-hook-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn discovery_needs_a_port_and_a_64_character_token() {
        let dir = temp_dir("discovery");
        assert!(read_discovery(&dir).is_none());
        std::fs::write(dir.join("bridge.json"), r#"{"port": 47821}"#).unwrap();
        std::fs::write(dir.join("token"), "short").unwrap();
        assert!(read_discovery(&dir).is_none());
        std::fs::write(dir.join("token"), "a".repeat(64)).unwrap();
        assert_eq!(read_discovery(&dir), Some((47821, "a".repeat(64))));
    }

    #[test]
    fn relay_posts_the_event_with_the_token_and_reads_202() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let token = "b".repeat(64);
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = vec![0u8; 4096];
            let n = stream.read(&mut buf).unwrap();
            stream.write_all(b"HTTP/1.1 202 Accepted\r\nContent-Length: 0\r\n\r\n").unwrap();
            String::from_utf8_lossy(&buf[..n]).to_string()
        });

        let dir = temp_dir("relay");
        std::fs::write(dir.join("bridge.json"), format!(r#"{{"port": {port}}}"#)).unwrap();
        std::fs::write(dir.join("token"), &token).unwrap();
        let text = hook("Stop", json!({})).to_string();
        assert!(relay(&text, "claude-code", &dir, 1_000_000_000));

        let request = server.join().unwrap();
        assert!(request.starts_with("POST /v1/event HTTP/1.1"), "{request}");
        assert!(request.contains(&format!("Authorization: Bearer {token}")));
        assert!(request.contains(r#""event":"task.end""#), "{request}");
        assert!(request.contains(r#""ts":"2001-09-09T01:46:40Z""#), "{request}");
    }

    #[test]
    fn hatch_names_the_argument_or_the_current_folder() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(hatch_project(&args(&[]), "D:\\work\\desktop-pet"), "desktop-pet");
        assert_eq!(hatch_project(&args(&["api"]), "D:\\work\\desktop-pet"), "api");
        assert_eq!(hatch_project(&args(&["--quiet"]), "/home/me/web"), "web");
        assert_eq!(hatch_project(&args(&["--name", "Mochi"]), "/home/me/web"), "web");
        assert_eq!(hatch_project(&args(&["--name", "Mochi", "api"]), "/home/me/web"), "api");
        assert_eq!(hatch_name(&args(&["api", "--name", " Mochi "])), Some("Mochi".into()));
        assert_eq!(hatch_name(&args(&["--name"])), None);
    }

    #[test]
    fn hatch_request_posts_to_the_hatch_route() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = vec![0u8; 4096];
            let n = stream.read(&mut buf).unwrap();
            stream.write_all(b"HTTP/1.1 202 Accepted\r\nContent-Length: 0\r\n\r\n").unwrap();
            String::from_utf8_lossy(&buf[..n]).to_string()
        });
        let dir = temp_dir("hatch");
        std::fs::write(dir.join("bridge.json"), format!(r#"{{"port": {port}}}"#)).unwrap();
        std::fs::write(dir.join("token"), "c".repeat(64)).unwrap();
        assert!(request_hatch(&dir, "api", false, Some("Rex")));
        let request = server.join().unwrap();
        assert!(request.starts_with("POST /v1/hatch HTTP/1.1"), "{request}");
        assert!(request.contains(r#""project":"api""#) && request.contains(r#""hatch":false"#), "{request}");
        assert!(request.contains(r#""name":"Rex""#), "{request}");
        assert!(!request_hatch(&temp_dir("hatch-absent"), "api", true, None), "no pet running");
    }

    #[test]
    fn relay_fails_open_when_the_pet_is_not_running() {
        let dir = temp_dir("absent");
        assert!(!relay(&hook("Stop", json!({})).to_string(), "claude-code", &dir, 0));
        assert!(!relay("not json", "claude-code", &dir, 0));
    }
}
