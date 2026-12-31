//! The hook relay: `agentpaw.exe hook --source claude-code`.
//!
//! Claude Code runs this for each hook event. It reads the hook JSON from stdin, keeps only
//! the event type, session id, project folder name, tool name and, for file and web tools, the
//! file's name or the web host, and sends one Pet Bridge Protocol event to the running pet.
//! With "Show what commands are for" on (off by default), it also sends Claude's description of a shell command.
//! It never forwards paths, commands, file contents, tool output, prompts or messages. It fails open: any problem, including no pet running, exits 0 without output.
//!
//! It replaces the Node script the first version used, so users don't need Node installed.

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::{bridge, settings};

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
        "PostToolUse" | "PostToolUseFailure" => "tool.end",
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
/// has no session. The project comes from the hook's `cwd`; see `map_event_in`.
#[cfg(test)]
pub fn map_event(hook: &Value, source: &str, ts: &str) -> Option<Value> {
    map_event_in(hook, source, ts, None)
}

/// Like `map_event`, with the folder the session started in (Claude Code's
/// `CLAUDE_PROJECT_DIR`). That folder names the project when given: `cwd` changes whenever
/// the agent moves into a subfolder, which would move the session to another pet.
pub fn map_event_in(hook: &Value, source: &str, ts: &str, project_dir: Option<&str>) -> Option<Value> {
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
    let folder = project_dir.filter(|d| !d.is_empty()).or_else(|| hook.get("cwd").and_then(Value::as_str));
    if let Some(folder) = folder {
        let project = project_name(folder);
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
    // Stopping a tool with Esc is not a failure.
    let stopped = hook.get("is_interrupt").and_then(Value::as_bool) == Some(true);
    if hook["hook_event_name"] == "PostToolUseFailure" && !stopped {
        pbp["status"] = json!("error");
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

/// Adds Claude's description of a shell command, only when the user turned that on. Never the command.
fn add_description(pbp: &mut Value, hook: &Value, dir: &Path) {
    if !pbp["tool"].as_str().is_some_and(bridge::is_shell) {
        return;
    }
    let Some(text) = hook.pointer("/tool_input/description").and_then(Value::as_str) else {
        return;
    };
    let text = bridge::clean_description(text);
    if !text.is_empty() && settings::load(&dir.join("settings.json")).0.show_command_descriptions {
        pbp["target"] = json!(text);
    }
}

/// Full relay: hook JSON in, event out. Returns true if the pet took it.
pub fn relay(hook_text: &str, source: &str, dir: &Path, now_secs: u64, project_dir: Option<&str>) -> bool {
    let Ok(hook) = serde_json::from_str::<Value>(hook_text) else {
        return false;
    };
    let Some(mut pbp) = map_event_in(&hook, source, &iso_utc(now_secs), project_dir) else {
        return false;
    };
    let Some((port, token)) = read_discovery(dir) else {
        return false;
    };
    add_description(&mut pbp, &hook, dir);
    send(port, &token, &pbp.to_string())
}

/// What `agentpaw hatch` was asked to do.
#[derive(Debug, PartialEq, Eq)]
pub struct HatchArgs {
    pub project: String,
    pub avatar: Option<String>,
    pub name: Option<String>,
}

/// Reads `hatch [avatar] [name...] [--avatar A] [--name N] [--project P]`. The first plain word is
/// the avatar and the rest is the name, so `hatch dog Lady Bug` names the pet "Lady Bug". The
/// project is `--project`, else the folder the command runs in.
pub fn parse_hatch(args: &[String], cwd: &str) -> HatchArgs {
    let mut flags = std::collections::HashMap::new();
    let mut words = Vec::new();
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--avatar" | "--name" | "--project" => {
                if let Some(value) = it.next() {
                    flags.insert(arg.as_str(), value.trim().to_string());
                }
            }
            a if a.starts_with("--") => {}
            a => words.push(a.trim().to_string()),
        }
    }
    let given = |v: Option<String>| v.filter(|s| !s.is_empty());
    let avatar_flag = given(flags.remove("--avatar"));
    // With --avatar, every plain word is the name; otherwise the first word is the avatar.
    let rest = if avatar_flag.is_some() || words.is_empty() { &words[..] } else { &words[1..] };
    let avatar = avatar_flag.or_else(|| given(words.first().cloned()));
    let name = given(flags.remove("--name")).or_else(|| given(Some(rest.join(" "))));
    let project = match given(flags.remove("--project")) {
        Some(p) => p.chars().take(MAX_PROJECT).collect(),
        None => project_name(cwd),
    };
    HatchArgs { project, avatar, name }
}

/// The arguments as the `/hatch` and `/release` commands in Claude Code pass them (commands.rs):
/// `--claude` with everything the user typed as one argument, and `--dir` with the project
/// folder. Returns whether it is one of those, the folder if known, and the rest, word by word.
pub fn from_claude(args: &[String]) -> (bool, Option<String>, Vec<String>) {
    let claude = args.iter().any(|a| a == "--claude");
    let (mut dir, mut rest) = (None, Vec::new());
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--claude" => {}
            "--dir" => dir = it.next().filter(|d| !d.trim().is_empty()).cloned(),
            typed if claude => rest.extend(typed.split_whitespace().map(str::to_string)),
            _ => rest.push(arg.clone()),
        }
    }
    (claude, dir, rest)
}

/// `release [project]`: the first plain word, `--project`, else the current folder.
pub fn parse_release(args: &[String], cwd: &str) -> String {
    let flag = args.iter().position(|a| a == "--project").and_then(|i| args.get(i + 1));
    let word = args.iter().find(|a| !a.starts_with("--"));
    match flag.or(word).map(|p| p.trim()).filter(|p| !p.is_empty()) {
        Some(p) => p.chars().take(MAX_PROJECT).collect(),
        None => project_name(cwd),
    }
}

/// POSTs to the pet and returns the status code and body. None if the pet didn't answer.
fn post_reply(port: u16, token: &str, path: &str, body: &str) -> Option<(u16, String)> {
    let step = Duration::from_secs(2);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, step).ok()?;
    let _ = stream.set_write_timeout(Some(step));
    let _ = stream.set_read_timeout(Some(step));
    let request = format!(
        "POST {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {token}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(request.as_bytes()).ok()?;
    let mut reply = Vec::new();
    let _ = stream.take(64 * 1024).read_to_end(&mut reply);
    let text = String::from_utf8_lossy(&reply).to_string();
    let status = text.split_whitespace().nth(1)?.parse().ok()?;
    let body = text.split_once("\r\n\r\n").map(|(_, b)| b.to_string()).unwrap_or_default();
    Some((status, body))
}

/// Asks the running pet to hatch (or release) a project's pet. Returns what it did, in words.
/// Err says why it didn't.
pub fn request_hatch(dir: &Path, project: &str, hatch: bool, name: Option<&str>, avatar: Option<&str>) -> Result<String, String> {
    let (port, token) = read_discovery(dir).ok_or("agentpaw is not running")?;
    let mut body = json!({ "project": project, "hatch": hatch });
    if let Some(name) = name {
        body["name"] = json!(name);
    }
    if let Some(avatar) = avatar {
        body["avatar"] = json!(avatar);
    }
    match post_reply(port, &token, "/v1/hatch", &body.to_string()) {
        None => Err("agentpaw is not running".into()),
        Some((202, reply)) => Ok(serde_json::from_str::<Value>(&reply)
            .ok()
            .and_then(|v| v.get("message")?.as_str().map(str::to_string))
            .unwrap_or_else(|| "done".into())),
        Some((_, reply)) => Err(serde_json::from_str::<Value>(&reply)
            .ok()
            .and_then(|v| v.get("error")?.as_str().map(str::to_string))
            .unwrap_or_else(|| "the pet refused the request".into())),
    }
}

/// Entry point for `agentpaw hatch [avatar] [name]` and `agentpaw release [project]`.
/// Without `--project`, uses the current folder's name, the same name the hooks send.
/// Returns 0 if the pet agreed, 1 otherwise. For Claude Code's commands the answer is always
/// on stdout with 0, or Claude Code would show a failed command instead of the reason.
pub fn run_hatch(args: &[String], hatch: bool) -> i32 {
    let (claude, dir, args) = from_claude(args);
    let args = &args[..];
    // Inside Claude Code, the folder the session started in; else the current folder.
    let cwd = dir
        .or_else(|| std::env::var("CLAUDE_PROJECT_DIR").ok())
        .filter(|d| !d.is_empty())
        .unwrap_or_else(|| std::env::current_dir().map(|d| d.display().to_string()).unwrap_or_default());
    let (project, name, avatar) = if hatch {
        let a = parse_hatch(args, &cwd);
        (a.project, a.name, a.avatar)
    } else {
        (parse_release(args, &cwd), None, None)
    };
    let verb = if hatch { "hatch" } else { "release" };
    let result = if project.is_empty() {
        Err("no project: run it in a project folder or pass --project".to_string())
    } else {
        crate::bridge::app_dir()
            .and_then(|dir| request_hatch(&dir, &project, hatch, name.as_deref(), avatar.as_deref()))
    };
    match result {
        Ok(done) => {
            println!("agentpaw: {done}");
            0
        }
        Err(e) if claude => {
            println!("agentpaw: could not {verb} a pet: {e}");
            0
        }
        Err(e) => {
            eprintln!("agentpaw: could not {verb} a pet for '{project}': {e}");
            1
        }
    }
}

/// `say <text...> [--project P]`: the plain words are the message; every pet says it
/// unless `--project` names one.
pub fn parse_say(args: &[String]) -> (String, String) {
    let mut project = String::new();
    let mut words = Vec::new();
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        if arg == "--project" {
            project = it.next().map(|p| p.trim().chars().take(MAX_PROJECT).collect()).unwrap_or_default();
        } else {
            words.push(arg.as_str());
        }
    }
    (words.join(" ").trim().to_string(), project)
}

/// Asks the running pet to say something. Err says why it didn't.
pub fn request_say(dir: &Path, text: &str, project: &str) -> Result<(), String> {
    let (port, token) = read_discovery(dir).ok_or("agentpaw is not running")?;
    let body = json!({ "text": text, "project": project }).to_string();
    match post_reply(port, &token, "/v1/say", &body) {
        None => Err("agentpaw is not running".into()),
        Some((202, _)) => Ok(()),
        Some((_, reply)) => Err(serde_json::from_str::<Value>(&reply)
            .ok()
            .and_then(|v| v.get("error")?.as_str().map(str::to_string))
            .unwrap_or_else(|| "the pet refused the message".into())),
    }
}

/// Entry point for `agentpaw say Hi there!`. Returns 0 if the pet took the message.
pub fn run_say(args: &[String]) -> i32 {
    let (text, project) = parse_say(args);
    let result = if text.is_empty() {
        Err("nothing to say: agentpaw say Hi there!".to_string())
    } else {
        crate::bridge::app_dir().and_then(|dir| request_say(&dir, &text, &project))
    };
    match result {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("agentpaw: could not say that: {e}");
            1
        }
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
            let project_dir = std::env::var("CLAUDE_PROJECT_DIR").ok();
            relay(&input, &source, &dir, now.as_secs(), project_dir.as_deref());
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
            ("PostToolUseFailure", "tool.end"),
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
    fn a_failed_tool_says_so_without_its_error_text() {
        let failure = |extra| map_event(&hook("PostToolUseFailure", extra), "claude-code", TS).unwrap();
        let out = failure(json!({"tool_name": "Bash", "tool_input": {"command": "secret"}, "error": "secret output"}));
        assert_eq!((&out["status"], &out["tool"]), (&json!("error"), &json!("Bash")));
        assert!(!out.to_string().contains("secret"));
        assert!(failure(json!({"tool_name": "Bash", "is_interrupt": true})).get("status").is_none(), "stopped by the user");
        assert!(map_event(&hook("PostToolUse", json!({"tool_name": "Bash"})), "claude-code", TS).unwrap().get("status").is_none());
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
    fn a_command_description_is_sent_only_when_turned_on() {
        let dir = temp_dir("description");
        let sent = |tool: &str, input: Value| {
            let hook = hook("PreToolUse", json!({"tool_name": tool, "tool_input": input}));
            let mut out = map_event(&hook, "claude-code", TS).unwrap();
            add_description(&mut out, &hook, &dir);
            assert!(!out.to_string().contains("secret"), "{out}");
            out.get("target").and_then(Value::as_str).map(str::to_string)
        };
        let input = json!({"command": "rm secret", "description": "Clean up"});
        assert_eq!(sent("Bash", input.clone()), None, "no settings file");
        std::fs::write(dir.join("settings.json"), "{ nope").unwrap();
        assert_eq!(sent("Bash", input.clone()), None, "broken settings file");
        std::fs::write(dir.join("settings.json"), r#"{"showCommandDescriptions":true}"#).unwrap();
        assert_eq!(sent("Bash", input.clone()).as_deref(), Some("Clean up"));
        assert_eq!(sent("PowerShell", input.clone()).as_deref(), Some("Clean up"));
        assert_eq!(sent("Bash", json!({"command": "rm secret"})), None);
        assert_eq!(sent("Task", input), None, "shell tools only");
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
    fn the_start_folder_wins_over_the_current_folder() {
        let moved = hook("PreToolUse", json!({"cwd": "D:/work/desktop-pet/app/src", "tool_name": "Bash"}));
        let out = map_event_in(&moved, "claude-code", TS, Some("D:/work/desktop-pet")).unwrap();
        assert_eq!(out["project"], "desktop-pet");
        assert_eq!(map_event_in(&moved, "claude-code", TS, None).unwrap()["project"], "src", "without it, cwd");
        assert_eq!(map_event_in(&moved, "claude-code", TS, Some("")).unwrap()["project"], "src");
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
        assert!(relay(&text, "claude-code", &dir, 1_000_000_000, Some("D:/work/desktop-pet")));

        let request = server.join().unwrap();
        assert!(request.starts_with("POST /v1/event HTTP/1.1"), "{request}");
        assert!(request.contains(&format!("Authorization: Bearer {token}")));
        assert!(request.contains(r#""event":"task.end""#), "{request}");
        assert!(request.contains(r#""ts":"2001-09-09T01:46:40Z""#), "{request}");
        assert!(request.contains(r#""project":"desktop-pet""#), "the start folder names the project: {request}");
    }

    fn args(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn hatch_reads_avatar_then_name() {
        let cwd = "D:\\work\\desktop-pet";
        let parsed = |a: &[&str]| parse_hatch(&args(a), cwd);
        let none = HatchArgs { project: "desktop-pet".into(), avatar: None, name: None };
        assert_eq!(parsed(&[]), none);
        assert_eq!(parsed(&["cat", "Mochi"]), HatchArgs { avatar: Some("cat".into()), name: Some("Mochi".into()), ..none });
        let lady = parsed(&["dog", "Lady", "Bug"]);
        assert_eq!((lady.avatar.as_deref(), lady.name.as_deref()), (Some("dog"), Some("Lady Bug")));
        let flags = parsed(&["--name", "Rex", "--project", "api", "--avatar", "bot"]);
        assert_eq!(flags, HatchArgs { project: "api".into(), avatar: Some("bot".into()), name: Some("Rex".into()) });
        let mixed = parsed(&["--avatar", "penguin", "Pip"]);
        assert_eq!((mixed.avatar.as_deref(), mixed.name.as_deref()), (Some("penguin"), Some("Pip")));
        assert_eq!(parsed(&["--quiet", "--name"]).name, None);
    }

    #[test]
    fn say_takes_the_words_and_an_optional_project() {
        assert_eq!(parse_say(&args(&["Hi", "Bhavishya!"])), ("Hi Bhavishya!".into(), String::new()));
        assert_eq!(parse_say(&args(&["--project", "api", "hello"])), ("hello".into(), "api".into()));
        assert_eq!(parse_say(&args(&[])), (String::new(), String::new()));
    }

    #[test]
    fn release_names_the_argument_or_the_current_folder() {
        assert_eq!(parse_release(&args(&[]), "/home/me/web"), "web");
        assert_eq!(parse_release(&args(&["api"]), "/home/me/web"), "api");
        assert_eq!(parse_release(&args(&["--project", "docs"]), "/home/me/web"), "docs");
    }

    fn fake_pet(reply: &'static [u8]) -> (std::path::PathBuf, thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = vec![0u8; 4096];
            let n = stream.read(&mut buf).unwrap();
            stream.write_all(reply).unwrap();
            String::from_utf8_lossy(&buf[..n]).to_string()
        });
        let dir = temp_dir(&format!("hatch-{port}"));
        std::fs::write(dir.join("bridge.json"), format!(r#"{{"port": {port}}}"#)).unwrap();
        std::fs::write(dir.join("token"), "c".repeat(64)).unwrap();
        (dir, server)
    }

    #[test]
    fn hatch_request_posts_to_the_hatch_route() {
        let (dir, server) = fake_pet(b"HTTP/1.1 202 Accepted\r\nConnection: close\r\n\r\n{\"message\":\"hatched Rex for api.\"}");
        assert_eq!(request_hatch(&dir, "api", true, Some("Rex"), Some("dog")), Ok("hatched Rex for api.".into()));
        let request = server.join().unwrap();
        assert!(request.starts_with("POST /v1/hatch HTTP/1.1"), "{request}");
        assert!(request.contains(r#""project":"api""#) && request.contains(r#""hatch":true"#), "{request}");
        assert!(request.contains(r#""name":"Rex""#) && request.contains(r#""avatar":"dog""#), "{request}");
        let absent = request_hatch(&temp_dir("hatch-absent"), "api", true, None, None);
        assert_eq!(absent, Err("agentpaw is not running".into()));
    }

    #[test]
    fn claude_commands_pass_the_folder_and_the_words_typed() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let (claude, dir, rest) = from_claude(&args(&["--dir", "D:\\my work\\api", "--claude", " fox  Rusty's Pal "]));
        assert_eq!((claude, dir.as_deref()), (true, Some("D:\\my work\\api")));
        let hatch = parse_hatch(&rest, dir.as_deref().unwrap());
        assert_eq!((hatch.project.as_str(), hatch.avatar.as_deref(), hatch.name.as_deref()), ("api", Some("fox"), Some("Rusty's Pal")));
        // Nothing typed, and an older Claude Code that doesn't know the folder.
        assert_eq!(from_claude(&args(&["--dir", "", "--claude", ""])), (true, None, vec![]));
        // From a terminal, words stay as the shell split them.
        assert_eq!(from_claude(&args(&["fox", "Lady Bug"])), (false, None, args(&["fox", "Lady Bug"])));
    }

    #[test]
    fn a_refused_hatch_reports_the_pets_reason() {
        let reply = b"HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"error\":\"no avatar called 'dragon'\"}";
        let (dir, server) = fake_pet(reply);
        assert_eq!(request_hatch(&dir, "api", true, None, Some("dragon")), Err("no avatar called 'dragon'".into()));
        server.join().unwrap();
    }

    #[test]
    fn relay_fails_open_when_the_pet_is_not_running() {
        let dir = temp_dir("absent");
        assert!(!relay(&hook("Stop", json!({})).to_string(), "claude-code", &dir, 0, None));
        assert!(!relay("not json", "claude-code", &dir, 0, None));
    }
}
