//! Pet Bridge Protocol (PBP) v0.1 server. See docs/PROTOCOL.md.
//!
//! Localhost HTTP on 127.0.0.1 with a bearer token. Adapters send events; the
//! bridge keeps one state per session and reports the highest-priority state.
//! Event contents are never logged.

use std::collections::BTreeMap;
use std::collections::HashMap;
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server};

pub const PROTOCOL_VERSION: &str = "0.1";
const DEFAULT_PORT: u16 = 47821;
const PORT_TRIES: u16 = 5;
const MAX_EVENT_BODY: u64 = 16 * 1024;
const MAX_BATCH_BODY: u64 = 64 * 1024;
const RATE_PER_SEC: f64 = 30.0;
const RATE_BURST: f64 = 60.0;
const SHORT_STATE: Duration = Duration::from_secs(4);
const STUCK_STATE: Duration = Duration::from_secs(30);

type Reply = Response<Cursor<Vec<u8>>>;

/// Pet states, lowest to highest priority. Derived Ord follows this order,
/// so `max()` picks the highest-priority state.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PetState {
    Sleep,
    Idle,
    Success,
    Think,
    Work,
    Wait,
    Error,
}

#[derive(Deserialize)]
pub struct PbpEvent {
    pub v: String,
    pub source: String,
    pub session: String,
    pub event: String,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Effect {
    Set(PetState),
    Remove,
    Ignore,
}

/// Maps a PBP event type to its effect. Unknown types are ignored, as the spec requires.
pub fn effect_for(event: &str, status: Option<&str>) -> Effect {
    let is_error = status == Some("error");
    match event {
        "session.start" => Effect::Set(PetState::Idle),
        "prompt.submit" => Effect::Set(PetState::Think),
        "tool.start" => Effect::Set(PetState::Work),
        "tool.end" => Effect::Set(if is_error { PetState::Error } else { PetState::Work }),
        "wait.input" => Effect::Set(PetState::Wait),
        "task.end" => Effect::Set(if is_error { PetState::Error } else { PetState::Success }),
        "error" => Effect::Set(PetState::Error),
        "session.end" => Effect::Remove,
        _ => Effect::Ignore,
    }
}

/// Applies the timeouts from the spec. Success and error fall back after 4 s.
/// Work and think fall back to idle after 30 s with no new event.
/// (Simplification: success and error fall back to idle, not to the previous state.)
pub fn effective(state: PetState, since: Instant, now: Instant) -> PetState {
    let age = now.saturating_duration_since(since);
    match state {
        PetState::Success | PetState::Error if age > SHORT_STATE => PetState::Idle,
        PetState::Work | PetState::Think if age > STUCK_STATE => PetState::Idle,
        s => s,
    }
}

#[derive(Clone, Copy)]
struct SessionEntry {
    state: PetState,
    since: Instant,
}

#[derive(Default)]
pub struct Pet {
    sessions: Mutex<HashMap<String, SessionEntry>>,
}

impl Pet {
    pub fn apply(&self, session: &str, event: &str, status: Option<&str>, now: Instant) {
        let mut sessions = self.sessions.lock().unwrap();
        match effect_for(event, status) {
            Effect::Set(state) => {
                sessions.insert(session.to_string(), SessionEntry { state, since: now });
            }
            Effect::Remove => {
                sessions.remove(session);
            }
            Effect::Ignore => {}
        }
    }

    /// Highest-priority state across sessions, plus each session's state.
    pub fn snapshot(&self, now: Instant) -> (PetState, BTreeMap<String, PetState>) {
        let sessions = self.sessions.lock().unwrap();
        let per_session: BTreeMap<String, PetState> = sessions
            .iter()
            .map(|(id, e)| (id.clone(), effective(e.state, e.since, now)))
            .collect();
        let overall = per_session.values().copied().max().unwrap_or(PetState::Sleep);
        (overall, per_session)
    }
}

struct Bucket {
    tokens: f64,
    last: Instant,
}

impl Bucket {
    fn new(now: Instant) -> Self {
        Bucket { tokens: RATE_BURST, last: now }
    }

    fn take(&mut self, now: Instant) -> bool {
        let elapsed = now.saturating_duration_since(self.last).as_secs_f64();
        self.tokens = (self.tokens + elapsed * RATE_PER_SEC).min(RATE_BURST);
        self.last = now;
        if self.tokens >= 1.0 {
            self.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

fn version_ok(v: &str) -> bool {
    v.split('.').next() == Some("0")
}

fn valid_session(s: &str) -> bool {
    !s.is_empty() && s.len() <= 128 && !s.chars().any(|c| c.is_control())
}

fn valid_source(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 32
        && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn authorized(req: &Request, token: &str) -> bool {
    let want = format!("Bearer {token}");
    req.headers()
        .iter()
        .any(|h| h.field.equiv("Authorization") && ct_eq(h.value.as_str().as_bytes(), want.as_bytes()))
}

fn json_reply(code: u16, body: serde_json::Value) -> Reply {
    Response::from_string(body.to_string())
        .with_status_code(code)
        .with_header(Header::from_bytes("Content-Type", "application/json").unwrap())
}

fn read_body(req: &mut Request, limit: u64) -> Result<String, u16> {
    let mut buf = Vec::new();
    req.as_reader()
        .take(limit + 1)
        .read_to_end(&mut buf)
        .map_err(|_| 400u16)?;
    if buf.len() as u64 > limit {
        return Err(413);
    }
    String::from_utf8(buf).map_err(|_| 400)
}

fn handle_events(pet: &Pet, bucket: &mut Bucket, req: &mut Request, batch: bool) -> Reply {
    let limit = if batch { MAX_BATCH_BODY } else { MAX_EVENT_BODY };
    let body = match read_body(req, limit) {
        Ok(b) => b,
        Err(413) => return json_reply(413, json!({ "error": "body too large" })),
        Err(_) => return json_reply(400, json!({ "error": "bad request" })),
    };

    let events: Vec<PbpEvent> = if batch {
        match serde_json::from_str(&body) {
            Ok(v) => v,
            Err(_) => return json_reply(400, json!({ "error": "invalid batch" })),
        }
    } else {
        match serde_json::from_str::<PbpEvent>(&body) {
            Ok(e) => vec![e],
            Err(_) => return json_reply(400, json!({ "error": "invalid event" })),
        }
    };

    let all_valid = events
        .iter()
        .all(|e| version_ok(&e.v) && valid_session(&e.session) && valid_source(&e.source));
    if !all_valid {
        return json_reply(400, json!({ "error": "invalid event fields" }));
    }

    let mut accepted = 0usize;
    for e in &events {
        let now = Instant::now();
        if !bucket.take(now) {
            return json_reply(429, json!({ "error": "rate limited", "accepted": accepted }));
        }
        pet.apply(&e.session, &e.event, e.status.as_deref(), now);
        accepted += 1;
    }
    json_reply(202, json!({ "accepted": accepted }))
}

fn route(pet: &Pet, token: &str, bucket: &mut Bucket, req: &mut Request) -> Reply {
    let path = req.url().split('?').next().unwrap_or("").to_string();
    let method = req.method().clone();

    let expected = match path.as_str() {
        "/v1/health" | "/v1/state" => Method::Get,
        "/v1/event" | "/v1/events" => Method::Post,
        _ => return json_reply(404, json!({ "error": "not found" })),
    };
    if method != expected {
        return json_reply(405, json!({ "error": "method not allowed" }));
    }
    if path != "/v1/health" && !authorized(req, token) {
        return json_reply(401, json!({ "error": "unauthorized" }));
    }

    match path.as_str() {
        "/v1/health" => json_reply(200, json!({ "ok": true, "version": PROTOCOL_VERSION })),
        "/v1/state" => {
            let (overall, sessions) = pet.snapshot(Instant::now());
            json_reply(200, json!({ "overall": overall, "sessions": sessions }))
        }
        "/v1/event" => handle_events(pet, bucket, req, false),
        _ => handle_events(pet, bucket, req, true),
    }
}

fn load_or_create_token(path: &Path) -> Result<String, String> {
    if let Ok(existing) = fs::read_to_string(path) {
        let t = existing.trim().to_string();
        if t.len() == 64 {
            restrict_to_user(path);
            return Ok(t);
        }
    }
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|e| e.to_string())?;
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    fs::write(path, &token).map_err(|e| e.to_string())?;
    restrict_to_user(path);
    Ok(token)
}

/// Best effort on Windows: remove inherited ACEs and grant only the current user.
fn restrict_to_user(path: &Path) {
    if let Ok(user) = std::env::var("USERNAME") {
        let _ = Command::new("icacls")
            .arg(path)
            .args(["/inheritance:r", "/grant:r"])
            .arg(format!("{user}:F"))
            .output();
    }
}

fn bind() -> Result<(Server, u16), String> {
    let mut last = String::from("no ports tried");
    for port in DEFAULT_PORT..DEFAULT_PORT + PORT_TRIES {
        match Server::http(("127.0.0.1", port)) {
            Ok(server) => return Ok((server, port)),
            Err(e) => last = e.to_string(),
        }
    }
    Err(format!("could not bind a port: {last}"))
}

/// Starts the bridge in `dir` (the app data folder). Runs a background thread.
pub fn start(dir: &Path) -> Result<Arc<Pet>, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let token = load_or_create_token(&dir.join("token"))?;

    let (server, port) = bind()?;
    let discovery: PathBuf = dir.join("bridge.json");
    let info = json!({ "port": port, "pid": std::process::id(), "version": PROTOCOL_VERSION });
    fs::write(&discovery, info.to_string()).map_err(|e| e.to_string())?;

    let pet = Arc::new(Pet::default());
    let worker_pet = Arc::clone(&pet);
    thread::spawn(move || {
        let mut bucket = Bucket::new(Instant::now());
        for mut req in server.incoming_requests() {
            let reply = route(&worker_pet, &token, &mut bucket, &mut req);
            let _ = req.respond(reply);
        }
    });
    Ok(pet)
}

/// Starts the bridge in %APPDATA%\agentpaw.
pub fn start_default() -> Result<Arc<Pet>, String> {
    let base = std::env::var_os("APPDATA").ok_or("APPDATA is not set")?;
    start(&PathBuf::from(base).join("agentpaw"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_mapping() {
        assert_eq!(effect_for("session.start", None), Effect::Set(PetState::Idle));
        assert_eq!(effect_for("tool.end", Some("error")), Effect::Set(PetState::Error));
        assert_eq!(effect_for("tool.end", Some("ok")), Effect::Set(PetState::Work));
        assert_eq!(effect_for("task.end", Some("ok")), Effect::Set(PetState::Success));
        assert_eq!(effect_for("session.end", None), Effect::Remove);
        assert_eq!(effect_for("something.new", None), Effect::Ignore);
    }

    #[test]
    fn priority_order() {
        assert!(PetState::Error > PetState::Wait);
        assert!(PetState::Wait > PetState::Work);
        assert!(PetState::Work > PetState::Think);
        assert!(PetState::Think > PetState::Success);
        assert!(PetState::Success > PetState::Idle);
        assert!(PetState::Idle > PetState::Sleep);
    }

    #[test]
    fn highest_priority_across_sessions() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply("a", "tool.start", None, now);
        pet.apply("b", "wait.input", None, now);
        let (overall, per) = pet.snapshot(now);
        assert_eq!(overall, PetState::Wait);
        assert_eq!(per["a"], PetState::Work);
        assert_eq!(per["b"], PetState::Wait);
    }

    #[test]
    fn session_end_removes_and_empty_is_sleep() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply("a", "session.start", None, now);
        pet.apply("a", "session.end", None, now);
        assert_eq!(pet.snapshot(now).0, PetState::Sleep);
    }

    #[test]
    fn timeouts() {
        let t0 = Instant::now();
        assert_eq!(effective(PetState::Success, t0, t0 + Duration::from_secs(5)), PetState::Idle);
        assert_eq!(effective(PetState::Work, t0, t0 + Duration::from_secs(10)), PetState::Work);
        assert_eq!(effective(PetState::Work, t0, t0 + Duration::from_secs(31)), PetState::Idle);
        assert_eq!(effective(PetState::Wait, t0, t0 + Duration::from_secs(600)), PetState::Wait);
    }

    #[test]
    fn rate_limit_burst() {
        let now = Instant::now();
        let mut bucket = Bucket::new(now);
        let allowed = (0..61).filter(|_| bucket.take(now)).count();
        assert_eq!(allowed, 60);
    }

    #[test]
    fn version_and_fields() {
        assert!(version_ok("0.1"));
        assert!(!version_ok("1.0"));
        assert!(valid_source("claude-code"));
        assert!(!valid_source("Claude Code"));
        assert!(!valid_session(""));
    }

    #[test]
    fn token_compare() {
        assert!(ct_eq(b"abc", b"abc"));
        assert!(!ct_eq(b"abc", b"abd"));
        assert!(!ct_eq(b"abc", b"ab"));
    }
}
