//! Pet Bridge Protocol (PBP) v0.1 server. See docs/PROTOCOL.md.
//!
//! Localhost HTTP on 127.0.0.1 with a bearer token. Adapters send events; the
//! bridge keeps one state per session and reports the highest-priority state.
//! Event contents are never logged.

use std::collections::BTreeMap;
use std::collections::HashMap;
use std::fs;
use std::io::{Cursor, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use crate::settings::Timings;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server};

pub const PROTOCOL_VERSION: &str = "0.1";
const DEFAULT_PORT: u16 = 47821;
/// Another first port to try, so a test copy can run beside the real app.
const PORT_VAR: &str = "AGENTPAW_PORT";

fn first_port() -> u16 {
    port_from(std::env::var(PORT_VAR).ok().as_deref())
}

fn port_from(value: Option<&str>) -> u16 {
    let port = value.and_then(|v| v.parse().ok()).unwrap_or(DEFAULT_PORT);
    if (1024..=u16::MAX - PORT_TRIES).contains(&port) { port } else { DEFAULT_PORT }
}
const PORT_TRIES: u16 = 5;
const MAX_EVENT_BODY: u64 = 16 * 1024;
const MAX_BATCH_BODY: u64 = 64 * 1024;
const MAX_DRAIN: u64 = 1024 * 1024;
const RATE_PER_SEC: f64 = 30.0;
const RATE_BURST: f64 = 60.0;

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
    #[serde(default)]
    pub project: Option<String>,
    #[serde(default)]
    pub tool: Option<String>,
    /// What the tool works on: a file name or a web host. Never a path or content.
    #[serde(default)]
    pub target: Option<String>,
}

/// What one pet shows: the project it belongs to, its state, a line about the session behind
/// that state ("editing App.tsx"), and the pet's name. Sessions with no project belong to the
/// project "", which has no pet. The bridge leaves `name` empty; the window layer fills it in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PetView {
    pub project: String,
    pub state: PetState,
    pub text: Option<String>,
    pub name: Option<String>,
    /// Avatar for a hatched pet that has its own; None uses the avatar setting.
    pub avatar: Option<String>,
    /// The tool the session is using ("Read", "Grep"), so the pet can read or search. Never its input.
    pub tool: Option<String>,
    /// When the pet was hatched, in ms since 1970, so a new pet can play its hatch once.
    pub born: Option<u64>,
    /// How large the pet is, in percent. None is 100.
    pub size: Option<u32>,
    /// The project's latest failed tool, as a number that grows with each one. The work goes on,
    /// so this is not a state: the pet only winces.
    pub failure: Option<u64>,
    /// The user hid this pet, and Claude does not need them now. Set by the window layer.
    pub hidden: bool,
}

const MAX_LABEL: usize = 40;

/// Removes control characters and whitespace at the ends, and limits the length.
pub fn clean_label(raw: &str) -> String {
    let visible: String = raw.chars().filter(|c| !c.is_control()).collect();
    visible.trim().chars().take(MAX_LABEL).collect()
}

/// Longest command description: what fits on the bubble's two lines.
const MAX_DESCRIPTION: usize = 55;

pub fn is_shell(tool: &str) -> bool {
    matches!(tool, "Bash" | "PowerShell")
}

/// A command's description on one line, cut at a whole word with "…" when it is too long.
pub fn clean_description(raw: &str) -> String {
    let spaced: String = raw.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let line = spaced.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.chars().count() <= MAX_DESCRIPTION {
        return line;
    }
    let cut: String = line.chars().take(MAX_DESCRIPTION).collect();
    let whole = match cut.rfind(' ') {
        Some(end) => cut[..end].to_string(),
        None => cut.chars().take(MAX_DESCRIPTION - 1).collect(),
    };
    format!("{whole}…")
}

/// What a tool call is doing, in plain words: "editing App.tsx", "searching the code".
/// `target` is a file name or web host from the relay; tools that don't name one ignore it.
pub fn stage(tool: Option<&str>, target: Option<&str>) -> String {
    let target = target.filter(|t| !t.is_empty());
    let with = |verb: &str, fallback: &str| match target {
        Some(t) => format!("{verb} {t}"),
        None => fallback.to_string(),
    };
    let Some(tool) = tool.filter(|t| !t.is_empty()) else {
        return "working".to_string();
    };
    match tool {
        "Read" => with("reading", "reading files"),
        "Edit" | "MultiEdit" | "NotebookEdit" => with("editing", "editing files"),
        "Write" => with("writing", "writing files"),
        "Grep" => "searching the code".to_string(),
        "Glob" | "LS" => "looking through files".to_string(),
        "Bash" | "PowerShell" => target.unwrap_or("running commands").to_string(),
        "BashOutput" | "KillShell" => "running commands".to_string(),
        "WebFetch" => with("reading", "reading the web"),
        "WebSearch" => "searching the web".to_string(),
        "Task" | "Agent" => "handing work to a helper".to_string(),
        "TodoWrite" => "planning".to_string(),
        "Skill" => "following a skill".to_string(),
        t if t.starts_with("mcp__") => match t.split("__").nth(1).filter(|s| !s.is_empty()) {
            Some(server) => format!("using {server}"),
            None => "using a tool".to_string(),
        },
        _ => "working".to_string(),
    }
}

/// The line for a session's state, for example "editing App.tsx". The pet's name is added by
/// the window layer. None for idle and sleep.
pub fn summary_text(state: PetState, tool: Option<&str>, target: Option<&str>) -> Option<String> {
    let line = match state {
        PetState::Wait => "needs your input".to_string(),
        PetState::Error => "hit an error".to_string(),
        PetState::Success => "task finished".to_string(),
        PetState::Think => "thinking".to_string(),
        PetState::Work => stage(tool, target),
        PetState::Idle | PetState::Sleep => return None,
    };
    Some(line)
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
        "tool.end" => Effect::Set(PetState::Work), // also after a failure: Claude works on
        "wait.input" => Effect::Set(PetState::Wait),
        "task.end" => Effect::Set(if is_error { PetState::Error } else { PetState::Success }),
        "error" => Effect::Set(PetState::Error),
        "session.end" => Effect::Remove,
        _ => Effect::Ignore,
    }
}

/// Applies the timeouts from the settings. Success and error fall back to idle after the short
/// timeout. Work and think last until Stop; only a session silent for the silent-work timeout
/// (crashed, or interrupted, which sends no Stop) falls back to idle. Idle
/// with no events for the idle-sleep timeout goes to sleep.
/// (Simplification: success and error fall back to idle, not to the previous state.)
pub fn effective(state: PetState, since: Instant, now: Instant, timings: &Timings) -> PetState {
    let age = now.saturating_duration_since(since);
    let base = match state {
        PetState::Success | PetState::Error if age > timings.short_state() => PetState::Idle,
        PetState::Work | PetState::Think if age > timings.silent_work() => PetState::Idle,
        s => s,
    };
    if base == PetState::Idle && age > timings.idle_sleep() {
        PetState::Sleep
    } else {
        base
    }
}

/// How long a dev test state shows before the pet goes back to its real sessions.
pub const DEV_HOLD: Duration = Duration::from_secs(30);

/// A session's state now. A dev test state ends after `DEV_HOLD`, so a test press never hides
/// a real session for long.
fn session_state(id: &str, e: &SessionEntry, now: Instant, timings: &Timings) -> PetState {
    let state = effective(e.state, e.since, now, timings);
    let is_dev = id == DEV_SESSION || id.starts_with(&format!("{DEV_SESSION}:"));
    if is_dev && now.saturating_duration_since(e.since) > DEV_HOLD && state != PetState::Sleep {
        PetState::Idle
    } else {
        state
    }
}

#[derive(Clone)]
struct SessionEntry {
    state: PetState,
    since: Instant,
    project: Option<String>,
    tool: Option<String>,
    target: Option<String>,
    failure: Option<u64>,
}

/// A request from `agentpaw hatch` / `release`, checked and cleaned.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hatch {
    pub project: String,
    /// False releases the project's pet.
    pub hatch: bool,
    pub name: Option<String>,
    /// What the user typed for the avatar ("penguin"); the app resolves it.
    pub avatar: Option<String>,
}

/// A message for a pet to say, from `agentpaw say`. `project` "" is every pet.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Say {
    pub project: String,
    pub text: String,
}

/// Longest message a pet says, in characters.
pub const MAX_SAY: usize = 80;

type SayHandler = Box<dyn Fn(Say) + Send>;

/// Handles a hatch request. Returns what it did, in words, for the caller. An error is sent
/// back as a 400 with its message.
type HatchHandler = Box<dyn Fn(Hatch) -> Result<String, String> + Send>;

#[derive(Default)]
pub struct Pet {
    sessions: Mutex<HashMap<String, SessionEntry>>,
    timings: Mutex<Timings>,
    /// How many tools have failed since the app started.
    failures: AtomicU64,
    on_hatch: Mutex<Option<HatchHandler>>,
    on_say: Mutex<Option<SayHandler>>,
}

impl Pet {
    /// Sets what POST /v1/hatch does. Until set, hatch requests are accepted and dropped.
    pub fn set_on_hatch(&self, handler: impl Fn(Hatch) -> Result<String, String> + Send + 'static) {
        *self.on_hatch.lock().unwrap() = Some(Box::new(handler));
    }

    /// Sets what POST /v1/say does. Until set, messages are accepted and dropped.
    pub fn set_on_say(&self, handler: impl Fn(Say) + Send + 'static) {
        *self.on_say.lock().unwrap() = Some(Box::new(handler));
    }

    /// Applies an event without a project. Used by tests; the bridge itself uses `apply_detail`.
    #[allow(dead_code)]
    pub fn apply(&self, session: &str, event: &str, status: Option<&str>, now: Instant) {
        self.apply_detail(session, event, status, None, None, now);
    }

    /// Like `apply`, and also keeps the project name and tool name. A session keeps the first
    /// project it reported; later ones (or none) don't change it.
    pub fn apply_detail(
        &self,
        session: &str,
        event: &str,
        status: Option<&str>,
        project: Option<&str>,
        tool: Option<&str>,
        now: Instant,
    ) {
        self.apply_target(session, event, status, project, tool, None, now);
    }

    /// Like `apply_detail`, and also keeps what the tool works on (a file name or web host).
    #[allow(clippy::too_many_arguments)]
    pub fn apply_target(
        &self,
        session: &str,
        event: &str,
        status: Option<&str>,
        project: Option<&str>,
        tool: Option<&str>,
        target: Option<&str>,
        now: Instant,
    ) {
        let mut sessions = self.sessions.lock().unwrap();
        match effect_for(event, status) {
            Effect::Set(state) => {
                let previous = sessions.get(session).cloned();
                // A session keeps the first project it reported, so it never jumps between pets.
                let started = previous.as_ref().and_then(|e| e.tool.clone().map(|t| (Some(t), e.target.clone())));
                let failure = if event == "tool.end" && status == Some("error") {
                    Some(self.failures.fetch_add(1, Ordering::Relaxed) + 1)
                } else {
                    previous.as_ref().and_then(|e| e.failure)
                };
                let project = previous
                    .and_then(|e| e.project)
                    .or_else(|| project.map(clean_label).filter(|p| !p.is_empty()));
                let is_tool = matches!(event, "tool.start" | "tool.end");
                let keep = |v: Option<&str>| v.map(clean_label).filter(|t| is_tool && !t.is_empty());
                let target = match tool {
                    Some(t) if is_tool && is_shell(t) => target.map(clean_description).filter(|t| !t.is_empty()),
                    _ => keep(target),
                };
                let tool = keep(tool);
                // Tools can run at the same time. One that finishes doesn't replace the text of the
                // latest one to start.
                let (tool, target) = match started {
                    Some(latest) if event == "tool.end" => latest,
                    _ => (tool, target),
                };
                sessions.insert(
                    session.to_string(),
                    SessionEntry { state, since: now, project, tool, target, failure },
                );
            }
            Effect::Remove => {
                sessions.remove(session);
            }
            Effect::Ignore => {}
        }
    }

    /// Highest-priority state across sessions, plus each session's state.
    /// Replaces the timings. Applies to the next state check, no restart needed.
    pub fn set_timings(&self, timings: Timings) {
        *self.timings.lock().unwrap() = timings;
    }

    pub fn timings(&self) -> Timings {
        self.timings.lock().unwrap().clone()
    }

    pub fn snapshot(&self, now: Instant) -> (PetState, BTreeMap<String, PetState>) {
        let sessions = self.sessions.lock().unwrap();
        let timings = self.timings();
        let per_session: BTreeMap<String, PetState> = sessions
            .iter()
            .map(|(id, e)| (id.clone(), session_state(id, e, now, &timings)))
            .collect();
        let overall = per_session.values().copied().max().unwrap_or(PetState::Sleep);
        (overall, per_session)
    }

    /// One view per project that has sessions, sorted by project name. Each project's view comes
    /// from its highest-priority session. Ties go to the session that changed most recently.
    pub fn views(&self, now: Instant) -> Vec<PetView> {
        let sessions = self.sessions.lock().unwrap();
        let timings = self.timings();
        let mut top: BTreeMap<String, (PetState, Instant, &SessionEntry)> = BTreeMap::new();
        let mut failures: BTreeMap<String, Option<u64>> = BTreeMap::new();
        for (id, e) in sessions.iter() {
            let key = (session_state(id, e, now, &timings), e.since);
            let project = e.project.clone().unwrap_or_default();
            let latest = failures.entry(project.clone()).or_default();
            *latest = (*latest).max(e.failure);
            let beats = top.get(&project).is_none_or(|(s, t, _)| key > (*s, *t));
            if beats {
                top.insert(project, (key.0, key.1, e));
            }
        }
        top.into_iter()
            .map(|(project, (state, _, e))| {
                let text = summary_text(state, e.tool.as_deref(), e.target.as_deref());
                let tool = if state == PetState::Work { e.tool.clone() } else { None };
                let failure = failures.get(&project).copied().flatten();
                PetView { project, state, text, name: None, avatar: None, tool, born: None, size: None, failure, hidden: false }
            })
            .collect()
    }
}

/// True if another instance answers the bridge health check on one of the default ports.
pub fn another_instance_running() -> bool {
    let first = first_port();
    (first..first + PORT_TRIES).any(probe_health)
}

/// True if a bridge on `port` answers GET /v1/health with ok. Never waits long.
pub fn probe_health(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(300)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let request = b"GET /v1/health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
    if stream.write_all(request).is_err() {
        return false;
    }
    let mut reply = String::new();
    let _ = stream.read_to_string(&mut reply);
    reply.starts_with("HTTP/1.1 200") && reply.contains("\"ok\":true")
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
        // Drain the rest (capped) so the client reads the 413 instead of a connection reset.
        let mut rest = req.as_reader().take(MAX_DRAIN);
        let _ = std::io::copy(&mut rest, &mut std::io::sink());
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
        pet.apply_target(
            &e.session,
            &e.event,
            e.status.as_deref(),
            e.project.as_deref(),
            e.tool.as_deref(),
            e.target.as_deref(),
            now,
        );
        accepted += 1;
    }
    json_reply(202, json!({ "accepted": accepted }))
}

/// Body of POST /v1/hatch. `hatch: false` releases the project's pet instead.
#[derive(Deserialize)]
struct HatchRequest {
    project: String,
    #[serde(default = "yes")]
    hatch: bool,
    /// Name for the new pet. Optional; the pet picks one when missing.
    #[serde(default)]
    name: Option<String>,
    /// Avatar for the new pet, as typed ("penguin"). Optional; the pet uses the default.
    #[serde(default)]
    avatar: Option<String>,
}

#[derive(Deserialize)]
struct SayRequest {
    text: String,
    #[serde(default)]
    project: Option<String>,
}

/// A message cleaned for the bubble: no control characters, trimmed, at most MAX_SAY characters.
pub fn clean_say(raw: &str) -> String {
    let visible: String = raw.chars().filter(|c| !c.is_control()).collect();
    visible.trim().chars().take(MAX_SAY).collect::<String>().trim_end().to_string()
}

fn handle_say(pet: &Pet, bucket: &mut Bucket, req: &mut Request) -> Reply {
    let body = match read_body(req, MAX_EVENT_BODY) {
        Ok(b) => b,
        Err(413) => return json_reply(413, json!({ "error": "body too large" })),
        Err(_) => return json_reply(400, json!({ "error": "bad request" })),
    };
    let Ok(request) = serde_json::from_str::<SayRequest>(&body) else {
        return json_reply(400, json!({ "error": "invalid say request" }));
    };
    let text = clean_say(&request.text);
    if text.is_empty() {
        return json_reply(400, json!({ "error": "nothing to say" }));
    }
    if !bucket.take(Instant::now()) {
        return json_reply(429, json!({ "error": "rate limited" }));
    }
    let project = request.project.as_deref().map(clean_label).unwrap_or_default();
    if let Some(handler) = pet.on_say.lock().unwrap().as_ref() {
        handler(Say { project, text });
    }
    json_reply(202, json!({ "said": true }))
}

fn yes() -> bool {
    true
}

fn handle_hatch(pet: &Pet, bucket: &mut Bucket, req: &mut Request) -> Reply {
    let body = match read_body(req, MAX_EVENT_BODY) {
        Ok(b) => b,
        Err(413) => return json_reply(413, json!({ "error": "body too large" })),
        Err(_) => return json_reply(400, json!({ "error": "bad request" })),
    };
    let Ok(request) = serde_json::from_str::<HatchRequest>(&body) else {
        return json_reply(400, json!({ "error": "invalid hatch request" }));
    };
    let project = clean_label(&request.project);
    if project.is_empty() {
        return json_reply(400, json!({ "error": "project is required" }));
    }
    if !bucket.take(Instant::now()) {
        return json_reply(429, json!({ "error": "rate limited" }));
    }
    let given = |v: Option<&str>| v.map(clean_label).filter(|s| !s.is_empty());
    let hatch = Hatch {
        project: project.clone(),
        hatch: request.hatch,
        name: given(request.name.as_deref()),
        avatar: given(request.avatar.as_deref()),
    };
    let mut reply = json!({ "project": project, "hatch": request.hatch });
    if let Some(handler) = pet.on_hatch.lock().unwrap().as_ref() {
        match handler(hatch) {
            Ok(message) => reply["message"] = json!(message),
            Err(e) => return json_reply(400, json!({ "error": e })),
        }
    }
    json_reply(202, reply)
}

fn route(pet: &Pet, token: &str, bucket: &mut Bucket, req: &mut Request) -> Reply {
    let path = req.url().split('?').next().unwrap_or("").to_string();
    let method = req.method().clone();

    let expected = match path.as_str() {
        "/v1/health" | "/v1/state" => Method::Get,
        "/v1/event" | "/v1/events" | "/v1/hatch" | "/v1/say" => Method::Post,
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
        "/v1/hatch" => handle_hatch(pet, bucket, req),
        "/v1/say" => handle_say(pet, bucket, req),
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
        let _ = crate::tool::quiet("icacls")
            .arg(path)
            .args(["/inheritance:r", "/grant:r"])
            .arg(format!("{user}:F"))
            .output();
    }
}

/// Binds 127.0.0.1 from `first_port`, trying a few ports. `first_port` 0 lets the OS choose (tests).
fn bind(first_port: u16) -> Result<(Server, u16), String> {
    if first_port == 0 {
        let server = Server::http(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
        let port = server.server_addr().to_ip().ok_or("no IP address")?.port();
        return Ok((server, port));
    }
    let mut last = String::from("no ports tried");
    for port in first_port..first_port + PORT_TRIES {
        match Server::http(("127.0.0.1", port)) {
            Ok(server) => return Ok((server, port)),
            Err(e) => last = e.to_string(),
        }
    }
    Err(format!("could not bind a port: {last}"))
}

const TICK: Duration = Duration::from_millis(200);

/// Starts the bridge in `dir` (the app data folder) on `first_port` (0 = any free port).
/// `on_change` is called from the bridge thread whenever the overall pet state changes,
/// including timeouts. Runs a background thread.
pub fn start(
    dir: &Path,
    first_port: u16,
    on_change: impl Fn(Vec<PetView>) + Send + 'static,
) -> Result<Arc<Pet>, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let token = load_or_create_token(&dir.join("token"))?;

    let (server, port) = bind(first_port)?;
    let discovery: PathBuf = dir.join("bridge.json");
    let info = json!({ "port": port, "pid": std::process::id(), "version": PROTOCOL_VERSION });
    fs::write(&discovery, info.to_string()).map_err(|e| e.to_string())?;

    let pet = Arc::new(Pet::default());
    let worker_pet = Arc::clone(&pet);
    thread::spawn(move || {
        let mut bucket = Bucket::new(Instant::now());
        let mut last: Option<Vec<PetView>> = None;
        loop {
            match server.recv_timeout(TICK) {
                Ok(Some(mut req)) => {
                    let reply = route(&worker_pet, &token, &mut bucket, &mut req);
                    let _ = req.respond(reply);
                }
                Ok(None) => {}
                Err(_) => break,
            }
            // Checked every tick, so timeouts (success, error, silent work) reach the UI too.
            let views = worker_pet.views(Instant::now());
            if last.as_ref() != Some(&views) {
                last = Some(views.clone());
                on_change(views);
            }
        }
    });
    Ok(pet)
}

/// The app folder: %APPDATA%\agentpaw. Holds the token, discovery file and settings.
pub fn app_dir() -> Result<PathBuf, String> {
    let base = std::env::var_os("APPDATA").ok_or("APPDATA is not set")?;
    Ok(PathBuf::from(base).join("agentpaw"))
}

/// Starts the bridge in the app folder. Timings come from the settings, see `Pet::set_timings`.
pub fn start_default(on_change: impl Fn(Vec<PetView>) + Send + 'static) -> Result<Arc<Pet>, String> {
    start(&app_dir()?, first_port(), on_change)
}

/// Session name used by the dev test buttons, so they never touch a real Claude session.
pub const DEV_SESSION: &str = "ui-test";

/// Dev session for a project, so a test in one pet window never moves another project's pet.
pub fn dev_session(project: Option<&str>) -> String {
    match project.filter(|p| !p.is_empty()) {
        Some(p) => format!("{DEV_SESSION}:{p}"),
        None => DEV_SESSION.to_string(),
    }
}

/// Maps a dev button's state name to the bridge event that produces it.
/// Returns (event, status). Unknown names return None.
pub fn dev_event_for(state: &str) -> Option<(&'static str, Option<&'static str>)> {
    match state {
        "idle" => Some(("session.start", None)),
        "think" => Some(("prompt.submit", None)),
        "work" => Some(("tool.start", None)),
        "wait" => Some(("wait.input", None)),
        "success" => Some(("task.end", Some("ok"))),
        "error" => Some(("error", None)),
        "sleep" | "clear" => Some(("session.end", None)),
        _ => None,
    }
}

/// Applies a dev button press to the test session through the normal event path.
pub fn dev_apply(pet: &Pet, state: &str, project: Option<&str>) -> Result<(), String> {
    let (event, status) = dev_event_for(state).ok_or_else(|| format!("unknown state: {state}"))?;
    pet.apply_detail(&dev_session(project), event, status, project, None, Instant::now());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_port_can_be_changed_but_only_to_a_usable_one() {
        assert_eq!(port_from(None), DEFAULT_PORT);
        assert_eq!(port_from(Some("48821")), 48821);
        for bad in ["", "web", "80", "65535", "70000"] {
            assert_eq!(port_from(Some(bad)), DEFAULT_PORT, "{bad}");
        }
    }

    fn eff(state: PetState, since: Instant, now: Instant) -> PetState {
        effective(state, since, now, &Timings::default())
    }

    #[test]
    fn helper_json_carries_project_and_tool_into_the_event() {
        let json = r#"{"v":"0.1","source":"claude-code","session":"s","event":"tool.start",
            "project":"desktop-pet","tool":"Bash","ts":"2026-12-08T10:00:00Z"}"#;
        let ev: PbpEvent = serde_json::from_str(json).unwrap();
        assert_eq!(ev.project.as_deref(), Some("desktop-pet"));
        assert_eq!(ev.tool.as_deref(), Some("Bash"));
        let plain: PbpEvent =
            serde_json::from_str(r#"{"v":"0.1","source":"x","session":"s","event":"wait.input"}"#).unwrap();
        assert_eq!(plain.project, None);
    }

    #[test]
    fn changed_timings_apply_without_restart() {
        let pet = Pet::default();
        let t0 = Instant::now();
        pet.apply("s", "session.start", None, t0);
        let after = t0 + Duration::from_secs(100);
        // Default idle sleep is 180 s, so 100 s of no events is still idle.
        assert_eq!(pet.snapshot(after).0, PetState::Idle);
        let mut quick = pet.timings();
        quick.idle_sleep_secs = 90;
        pet.set_timings(quick);
        assert_eq!(pet.snapshot(after).0, PetState::Sleep);
    }

    /// The first view, or an empty sleeping view when there are no sessions.
    fn view_of(pet: &Pet, now: Instant) -> PetView {
        pet.views(now)
            .into_iter()
            .next()
            .unwrap_or(PetView { project: String::new(), state: PetState::Sleep, text: None, name: None, avatar: None, tool: None, born: None, size: None, failure: None, hidden: false })
    }

    #[test]
    fn each_project_gets_its_own_view_sorted_by_name() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("a", "wait.input", None, Some("zeta"), None, now);
        pet.apply_detail("b", "tool.start", None, Some("alpha"), Some("Edit"), now);
        pet.apply_detail("c", "prompt.submit", None, None, None, now);
        let views = pet.views(now);
        let projects: Vec<&str> = views.iter().map(|v| v.project.as_str()).collect();
        assert_eq!(projects, vec!["", "alpha", "zeta"]);
        assert_eq!(views[2].state, PetState::Wait);
        assert_eq!(views[2].text.as_deref(), Some("needs your input"));
        assert_eq!(views[1].text.as_deref(), Some("editing files"));
    }

    #[test]
    fn a_project_is_driven_by_its_own_top_session() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("quiet", "session.start", None, Some("app"), None, now);
        pet.apply_detail("busy", "tool.start", None, Some("app"), Some("Bash"), now);
        let views = pet.views(now);
        assert_eq!(views.len(), 1, "two sessions in one project make one pet");
        assert_eq!(views[0].state, PetState::Work);
        assert_eq!(views[0].text.as_deref(), Some("running commands"));
    }

    #[test]
    fn a_test_state_gives_way_to_the_real_session_after_a_short_hold() {
        let pet = Pet::default();
        let start = Instant::now();
        let test = dev_session(Some("app"));
        pet.apply_detail("real", "task.end", Some("ok"), Some("app"), None, start);
        pet.apply_detail(&test, "prompt.submit", None, Some("app"), None, start);
        assert_eq!(pet.views(start)[0].state, PetState::Think, "the test state shows at first");
        let later = start + DEV_HOLD + Duration::from_secs(1);
        assert_eq!(pet.views(later)[0].state, PetState::Idle);
        assert_eq!(pet.snapshot(later).1[&test], PetState::Idle);
        pet.apply_detail("real", "tool.start", None, Some("app"), Some("Bash"), later);
        assert_eq!(pet.views(later)[0].state, PetState::Work, "a real session still drives the pet");
    }

    #[test]
    fn ended_project_disappears_from_views() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("s", "wait.input", None, Some("app"), None, now);
        pet.apply_detail("s", "session.end", None, Some("app"), None, now);
        assert!(pet.views(now).is_empty());
    }

    #[test]
    fn another_instance_probe_is_false_on_a_free_port() {
        let port = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap().local_addr().unwrap().port();
        assert!(!probe_health(port));
    }

    #[test]
    fn view_text_comes_from_the_top_session() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("a", "wait.input", None, Some("app-a"), None, now);
        pet.apply_detail("b", "tool.start", None, Some("app-b"), Some("Edit"), now);
        let view = view_of(&pet, now);
        assert_eq!(view.state, PetState::Wait);
        assert_eq!(view.text.as_deref(), Some("needs your input"));
    }

    #[test]
    fn view_text_per_state() {
        let now = Instant::now();
        let cases = [
            ("tool.start", Some("Bash"), "running commands"),
            ("tool.start", None, "working"),
            ("prompt.submit", None, "thinking"),
            ("task.end", Some("ok"), "task finished"),
            ("error", None, "hit an error"),
        ];
        for (event, status_or_tool, expected) in cases {
            let pet = Pet::default();
            let (status, tool) = match event {
                "tool.start" => (None, status_or_tool),
                _ => (status_or_tool, None),
            };
            pet.apply_detail("s", event, status, Some("p"), tool, now);
            assert_eq!(view_of(&pet, now).text.as_deref(), Some(expected), "event {event}");
        }
    }

    #[test]
    fn stages_describe_the_work_in_plain_words() {
        assert_eq!(stage(Some("Edit"), Some("App.tsx")), "editing App.tsx");
        assert_eq!(stage(Some("MultiEdit"), None), "editing files");
        assert_eq!(stage(Some("Write"), Some("notes.md")), "writing notes.md");
        assert_eq!(stage(Some("Read"), Some("lib.rs")), "reading lib.rs");
        assert_eq!(stage(Some("Grep"), Some("ignored")), "searching the code");
        assert_eq!(stage(Some("Glob"), None), "looking through files");
        assert_eq!(stage(Some("Bash"), None), "running commands");
        assert_eq!(stage(Some("WebFetch"), Some("docs.rs")), "reading docs.rs");
        assert_eq!(stage(Some("WebSearch"), None), "searching the web");
        assert_eq!(stage(Some("Task"), None), "handing work to a helper");
        assert_eq!(stage(Some("mcp__github__create_issue"), None), "using github");
        assert_eq!(stage(Some("SomethingNew"), None), "working");
        assert_eq!(stage(None, Some("x")), "working");
    }

    #[test]
    fn a_command_description_is_shown_and_cut_at_a_whole_word() {
        let example = "Fix Maple and recheck colours one tab at a time";
        for tool in ["Bash", "PowerShell"] {
            assert_eq!(stage(Some(tool), Some(example)), example);
            assert_eq!(stage(Some(tool), None), "running commands");
        }
        assert_eq!(clean_description(example), example);
        assert_eq!(clean_description(&"x".repeat(55)), "x".repeat(55));
        assert_eq!(clean_description(&"x".repeat(56)), format!("{}…", "x".repeat(54)));
        assert_eq!(clean_description(" a\n\tb\u{7} "), "a b");
        let long = "Run the frontend tests and rebuild the settings window to check the new checkbox";
        let cut = clean_description(long);
        assert_eq!(cut, "Run the frontend tests and rebuild the settings window…");
        assert_eq!(clean_description(&cut), cut, "cutting twice changes nothing");

        let (pet, now) = (Pet::default(), Instant::now());
        pet.apply_target("s", "tool.start", None, Some("p"), Some("Bash"), Some(long), now);
        assert_eq!(view_of(&pet, now).text, Some(cut));
    }

    #[test]
    fn a_finished_tool_does_not_replace_the_latest_one_to_start() {
        let (pet, now) = (Pet::default(), Instant::now());
        let send = |event: &str, tool: Option<&str>, target: Option<&str>| {
            pet.apply_target("s", event, None, Some("p"), tool, target, now);
            view_of(&pet, now).text.unwrap()
        };
        assert_eq!(send("tool.start", Some("Bash"), Some("First")), "First");
        assert_eq!(send("tool.start", Some("Bash"), Some("Second")), "Second");
        assert_eq!(send("tool.end", Some("Bash"), Some("First")), "Second");
        assert_eq!(send("tool.end", Some("Bash"), Some("Second")), "Second");
        assert_eq!(send("tool.start", Some("Bash"), None), "running commands", "no old description");
        assert_eq!(send("tool.end", Some("Edit"), Some("App.tsx")), "running commands");
        assert_eq!(send("prompt.submit", None, None), "thinking");
        assert_eq!(send("tool.end", Some("Edit"), Some("App.tsx")), "editing App.tsx", "nothing started since");
    }

    #[test]
    fn the_target_is_kept_for_tool_events_only() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_target("s", "tool.start", None, Some("p"), Some("Edit"), Some("App.tsx"), now);
        assert_eq!(view_of(&pet, now).text.as_deref(), Some("editing App.tsx"));
        pet.apply_target("s", "tool.start", None, None, Some("Read"), None, now);
        assert_eq!(view_of(&pet, now).text.as_deref(), Some("reading files"), "an old target is not reused");
        let long = "x".repeat(200);
        pet.apply_target("s", "tool.start", None, None, Some("Edit"), Some(&long), now);
        assert_eq!(view_of(&pet, now).text.unwrap().len(), "editing ".len() + MAX_LABEL);
    }

    #[test]
    fn events_carry_the_target_over_http() {
        let (tx, rx) = std::sync::mpsc::channel();
        let (port, token, _) = start_test_with("target", move |views| {
            let _ = tx.send(views);
        });
        let ev = r#"{"v":"0.1","source":"claude-code","session":"s1","event":"tool.start","project":"p","tool":"Edit","target":"App.tsx"}"#;
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), ev).0, 202);
        let views = loop {
            let views = rx.recv_timeout(Duration::from_secs(2)).unwrap();
            if !views.is_empty() {
                break views; // the first call may come before the event, with no sessions
            }
        };
        assert_eq!(views[0].text.as_deref(), Some("editing App.tsx"));
    }

    #[test]
    fn view_has_no_text_for_idle_and_sleep() {
        let pet = Pet::default();
        let now = Instant::now();
        dev_apply(&pet, "wait", None).unwrap();
        assert_eq!(view_of(&pet, now).text.as_deref(), Some("needs your input"));
        dev_apply(&pet, "clear", None).unwrap();
        pet.apply_detail("s", "session.start", None, Some("p"), None, now);
        assert_eq!(view_of(&pet, now), PetView { project: "p".into(), state: PetState::Idle, text: None, name: None, avatar: None, tool: None, born: None, size: None, failure: None, hidden: false });
        pet.apply_detail("s", "session.end", None, Some("p"), None, now);
        assert_eq!(view_of(&pet, now), PetView { project: String::new(), state: PetState::Sleep, text: None, name: None, avatar: None, tool: None, born: None, size: None, failure: None, hidden: false });
    }

    #[test]
    fn a_session_keeps_its_first_project() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("s", "prompt.submit", None, Some("desktop-pet"), None, now);
        pet.apply_detail("s", "tool.start", None, Some("app"), Some("Bash"), now);
        assert_eq!(view_of(&pet, now).project, "desktop-pet");
        pet.apply_detail("s", "session.end", None, None, None, now);
        pet.apply_detail("s", "session.start", None, Some("app"), None, now);
        assert_eq!(view_of(&pet, now).project, "app", "a new session starts fresh");
    }

    #[test]
    fn project_survives_events_without_one_and_tool_clears_on_prompt() {
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("s", "prompt.submit", None, Some("proj"), None, now);
        pet.apply_detail("s", "tool.start", None, None, Some("Read"), now);
        assert_eq!(view_of(&pet, now).text.as_deref(), Some("reading files"));
        pet.apply_detail("s", "prompt.submit", None, None, None, now);
        assert_eq!(view_of(&pet, now).text.as_deref(), Some("thinking"));
        assert_eq!(view_of(&pet, now).project, "proj");
    }

    #[test]
    fn labels_are_cleaned_and_limited() {
        assert_eq!(clean_label("  my\u{7}app \n"), "myapp");
        assert_eq!(clean_label(&"x".repeat(100)).chars().count(), MAX_LABEL);
        let pet = Pet::default();
        let now = Instant::now();
        pet.apply_detail("s", "wait.input", None, Some("   "), None, now);
        assert_eq!(view_of(&pet, now).project, "", "a blank project counts as none");
    }

    #[test]
    fn dev_buttons_map_to_bridge_events() {
        assert_eq!(dev_event_for("wait"), Some(("wait.input", None)));
        assert_eq!(dev_event_for("success"), Some(("task.end", Some("ok"))));
        assert_eq!(dev_event_for("clear"), Some(("session.end", None)));
        assert_eq!(dev_event_for("nonsense"), None);
    }

    #[test]
    fn dev_apply_sets_state_and_clear_removes_it() {
        let pet = Pet::default();
        dev_apply(&pet, "wait", None).unwrap();
        assert_eq!(pet.snapshot(Instant::now()).0, PetState::Wait);
        dev_apply(&pet, "clear", None).unwrap();
        assert_eq!(pet.snapshot(Instant::now()).0, PetState::Sleep);
        assert!(dev_apply(&pet, "nonsense", None).is_err());
    }

    #[test]
    fn event_mapping() {
        assert_eq!(effect_for("session.start", None), Effect::Set(PetState::Idle));
        assert_eq!(effect_for("tool.end", Some("error")), Effect::Set(PetState::Work));
        assert_eq!(effect_for("tool.end", Some("ok")), Effect::Set(PetState::Work));
        assert_eq!(effect_for("task.end", Some("ok")), Effect::Set(PetState::Success));
        assert_eq!(effect_for("session.end", None), Effect::Remove);
        assert_eq!(effect_for("something.new", None), Effect::Ignore);
    }

    #[test]
    fn a_failed_tool_is_counted_and_the_work_goes_on() {
        let (pet, now) = (Pet::default(), Instant::now());
        let send = |session: &str, event: &str, status: Option<&str>| {
            pet.apply_detail(session, event, status, Some("p"), Some("Bash"), now);
            let view = view_of(&pet, now);
            (view.state, view.failure)
        };
        assert_eq!(send("a", "tool.start", None), (PetState::Work, None));
        assert_eq!(send("a", "tool.end", Some("ok")), (PetState::Work, None));
        assert_eq!(send("a", "tool.end", Some("error")), (PetState::Work, Some(1)));
        assert_eq!(send("a", "tool.start", None), (PetState::Work, Some(1)), "no new failure");
        assert_eq!(send("b", "tool.end", Some("error")), (PetState::Work, Some(2)), "another session of the project");
        assert_eq!(send("a", "wait.input", None), (PetState::Wait, Some(2)));
        assert_eq!(send("b", "tool.end", Some("error")), (PetState::Wait, Some(3)), "a failure never hides a wait");
        let long_after = now + pet.timings().short_state() * 3;
        pet.apply_detail("c", "tool.end", Some("error"), Some("q"), None, now);
        assert_eq!(pet.views(long_after)[1].state, PetState::Work, "it does not turn idle while Claude thinks on");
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
        assert_eq!(eff(PetState::Success, t0, t0 + Duration::from_secs(5)), PetState::Idle);
        assert_eq!(eff(PetState::Work, t0, t0 + Duration::from_secs(10)), PetState::Work);
        // A long build or a long think sends no hook for minutes: still working, not idle.
        for state in [PetState::Work, PetState::Think] {
            assert_eq!(eff(state, t0, t0 + Duration::from_secs(5 * 60)), state);
            assert_eq!(eff(state, t0, t0 + Timings::default().silent_work()), state);
        }
        // Silent past the safety time (crashed, or interrupted with no Stop): it rests. The idle
        // time has passed as well by then, so it is asleep.
        let silent = Timings::default().silent_work() + Duration::from_secs(1);
        assert_eq!(eff(PetState::Work, t0, t0 + silent), PetState::Sleep);
        assert_eq!(eff(PetState::Think, t0, t0 + silent), PetState::Sleep);
        assert_eq!(eff(PetState::Wait, t0, t0 + Duration::from_secs(600)), PetState::Wait);
    }

    #[test]
    fn idle_sleeps_after_configured_time_without_events() {
        let t0 = Instant::now();
        let just_before = Timings::default().idle_sleep() - Duration::from_secs(1);
        let just_after = Timings::default().idle_sleep() + Duration::from_secs(1);
        assert_eq!(eff(PetState::Idle, t0, t0 + just_before), PetState::Idle);
        assert_eq!(eff(PetState::Idle, t0, t0 + just_after), PetState::Sleep);
        // Success falls back to idle after 4 s, then sleeps once the idle time has passed since the last event.
        assert_eq!(eff(PetState::Success, t0, t0 + Duration::from_secs(5)), PetState::Idle);
        assert_eq!(eff(PetState::Success, t0, t0 + just_after), PetState::Sleep);
        // Waiting for the user never sleeps.
        assert_eq!(eff(PetState::Wait, t0, t0 + Duration::from_secs(60 * 60)), PetState::Wait);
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

    // ---- HTTP tests: real server on a free port, raw HTTP/1.1 over TCP ----

    use std::net::TcpStream;

    /// Sends one request and returns (status, body). Uses Connection: close.
    fn request(port: u16, method: &str, path: &str, token: Option<&str>, body: &str) -> (u16, String) {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        let auth = token.map(|t| format!("Authorization: Bearer {t}\r\n")).unwrap_or_default();
        let req = format!(
            "{method} {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n{auth}Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        s.write_all(req.as_bytes()).unwrap();
        let mut resp = String::new();
        let _ = s.read_to_string(&mut resp);
        let status: u16 = resp.split_whitespace().nth(1).unwrap().parse().unwrap();
        let body = resp.split("\r\n\r\n").nth(1).unwrap_or("").to_string();
        (status, body)
    }

    /// Starts a bridge in a fresh temp folder on an OS-chosen port.
    fn start_test(name: &str) -> (u16, String, PathBuf) {
        start_test_with(name, |_| {})
    }

    fn start_test_with(
        name: &str,
        on_change: impl Fn(Vec<PetView>) + Send + 'static,
    ) -> (u16, String, PathBuf) {
        let dir = std::env::temp_dir().join(format!("agentpaw-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        start(&dir, 0, on_change).unwrap();
        let info: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.join("bridge.json")).unwrap()).unwrap();
        let port = info["port"].as_u64().unwrap() as u16;
        let token = fs::read_to_string(dir.join("token")).unwrap().trim().to_string();
        (port, token, dir)
    }

    const EVENT_TOOL_START: &str =
        r#"{"v":"0.1","source":"claude-code","session":"s1","event":"tool.start"}"#;

    #[test]
    fn health_needs_no_token() {
        let (port, _, _) = start_test("health");
        let (status, body) = request(port, "GET", "/v1/health", None, "");
        assert_eq!(status, 200);
        assert!(body.contains("\"ok\":true"), "{body}");
    }

    #[test]
    fn missing_or_wrong_token_is_401() {
        let (port, _, _) = start_test("auth");
        assert_eq!(request(port, "GET", "/v1/state", None, "").0, 401);
        assert_eq!(request(port, "GET", "/v1/state", Some("wrong"), "").0, 401);
        assert_eq!(request(port, "POST", "/v1/event", None, EVENT_TOOL_START).0, 401);
    }

    #[test]
    fn unknown_path_is_404_and_wrong_method_is_405() {
        let (port, token, _) = start_test("routes");
        assert_eq!(request(port, "GET", "/v1/nope", Some(&token), "").0, 404);
        assert_eq!(request(port, "GET", "/v1/event", Some(&token), "").0, 405);
    }

    #[test]
    fn event_changes_state() {
        let (port, token, _) = start_test("state");
        let (status, body) = request(port, "POST", "/v1/event", Some(&token), EVENT_TOOL_START);
        assert_eq!(status, 202, "{body}");
        let (status, body) = request(port, "GET", "/v1/state", Some(&token), "");
        assert_eq!(status, 200);
        assert!(body.contains("\"overall\":\"work\""), "{body}");
        assert!(body.contains("\"s1\":\"work\""), "{body}");
    }

    #[test]
    fn hatch_requests_reach_the_handler() {
        let dir = std::env::temp_dir().join(format!("agentpaw-test-{}-hatch", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let pet = start(&dir, 0, |_| {}).unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        pet.set_on_hatch(move |h: Hatch| {
            if h.avatar.as_deref() == Some("dragon") {
                return Err("no avatar called 'dragon'".into());
            }
            tx.send((h.project, h.hatch, h.name, h.avatar)).unwrap();
            Ok("hatched Mochi.".to_string())
        });
        let info: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.join("bridge.json")).unwrap()).unwrap();
        let port = info["port"].as_u64().unwrap() as u16;
        let token = fs::read_to_string(dir.join("token")).unwrap().trim().to_string();

        assert_eq!(request(port, "POST", "/v1/hatch", None, r#"{"project":"app"}"#).0, 401);
        let (status, body) = request(port, "POST", "/v1/hatch", Some(&token), r#"{"project":"app"}"#);
        assert_eq!(status, 202);
        assert!(body.contains("hatched Mochi."), "what it did reaches the caller: {body}");
        assert_eq!(rx.recv().unwrap(), ("app".to_string(), true, None, None));
        let named = r#"{"project":"app","name":" Mochi ","avatar":"penguin"}"#;
        assert_eq!(request(port, "POST", "/v1/hatch", Some(&token), named).0, 202);
        assert_eq!(rx.recv().unwrap(), ("app".to_string(), true, Some("Mochi".to_string()), Some("penguin".to_string())));
        let (status, body) = request(port, "POST", "/v1/hatch", Some(&token), r#"{"project":"app","avatar":"dragon"}"#);
        assert_eq!(status, 400);
        assert!(body.contains("no avatar called"), "the handler's reason reaches the caller: {body}");
        let release = r#"{"project":"app","hatch":false}"#;
        assert_eq!(request(port, "POST", "/v1/hatch", Some(&token), release).0, 202);
        assert_eq!(rx.recv().unwrap(), ("app".to_string(), false, None, None));
        assert_eq!(request(port, "POST", "/v1/hatch", Some(&token), r#"{"project":" "}"#).0, 400);
        assert_eq!(request(port, "POST", "/v1/hatch", Some(&token), "nope").0, 400);
        assert_eq!(request(port, "GET", "/v1/hatch", Some(&token), "").0, 405);
        assert!(rx.try_recv().is_err(), "bad requests never reach the handler");
    }

    #[test]
    fn say_requests_reach_the_handler_cleaned() {
        let dir = std::env::temp_dir().join(format!("agentpaw-test-{}-say", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let pet = start(&dir, 0, |_| {}).unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        pet.set_on_say(move |s| tx.send(s).unwrap());
        let info: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.join("bridge.json")).unwrap()).unwrap();
        let port = info["port"].as_u64().unwrap() as u16;
        let token = fs::read_to_string(dir.join("token")).unwrap().trim().to_string();

        assert_eq!(request(port, "POST", "/v1/say", None, r#"{"text":"hi"}"#).0, 401);
        assert_eq!(request(port, "POST", "/v1/say", Some(&token), r#"{"text":"  Hi Bhavishya!\u0007 "}"#).0, 202);
        assert_eq!(rx.recv().unwrap(), Say { project: String::new(), text: "Hi Bhavishya!".into() });
        assert_eq!(request(port, "POST", "/v1/say", Some(&token), r#"{"text":"yo","project":"api"}"#).0, 202);
        assert_eq!(rx.recv().unwrap().project, "api");
        assert_eq!(request(port, "POST", "/v1/say", Some(&token), r#"{"text":"   "}"#).0, 400);
        assert!(rx.try_recv().is_err());
        assert_eq!(clean_say(&"x".repeat(200)).chars().count(), MAX_SAY);
    }

    #[test]
    fn invalid_fields_are_400() {
        let (port, token, _) = start_test("invalid");
        let bad_version = r#"{"v":"1.0","source":"claude-code","session":"s1","event":"tool.start"}"#;
        let bad_source = r#"{"v":"0.1","source":"Claude Code","session":"s1","event":"tool.start"}"#;
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), bad_version).0, 400);
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), bad_source).0, 400);
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), "not json").0, 400);
    }

    #[test]
    fn unknown_event_type_is_accepted_and_ignored() {
        let (port, token, _) = start_test("unknown");
        let ev = r#"{"v":"0.1","source":"claude-code","session":"s1","event":"something.new"}"#;
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), ev).0, 202);
        let (_, body) = request(port, "GET", "/v1/state", Some(&token), "");
        assert!(body.contains("\"overall\":\"sleep\""), "{body}");
    }

    #[test]
    fn batch_is_accepted() {
        let (port, token, _) = start_test("batch");
        let batch = format!("[{EVENT_TOOL_START},{EVENT_TOOL_START}]");
        let (status, body) = request(port, "POST", "/v1/events", Some(&token), &batch);
        assert_eq!(status, 202);
        assert!(body.contains("\"accepted\":2"), "{body}");
    }

    #[test]
    fn oversized_event_is_413() {
        let (port, token, _) = start_test("oversize");
        let big = "x".repeat(17 * 1024);
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), &big).0, 413);
    }

    #[test]
    fn rate_limit_returns_429_after_burst() {
        let (port, token, _) = start_test("rate");
        // 61 events in one batch: the bucket holds 60, so the 61st is rejected.
        let batch = format!("[{}]", vec![EVENT_TOOL_START; 61].join(","));
        let (status, body) = request(port, "POST", "/v1/events", Some(&token), &batch);
        assert_eq!(status, 429, "{body}");
        assert!(body.contains("\"accepted\":60"), "{body}");
    }

    #[test]
    fn state_changes_are_reported_to_the_callback() {
        let (tx, rx) = std::sync::mpsc::channel();
        let (port, token, _) = start_test_with("callback", move |s| {
            let _ = tx.send(s);
        });
        assert_eq!(request(port, "POST", "/v1/event", Some(&token), EVENT_TOOL_START).0, 202);

        let deadline = Instant::now() + Duration::from_secs(3);
        let mut seen = Vec::new();
        while Instant::now() < deadline {
            if let Ok(view) = rx.recv_timeout(Duration::from_millis(100)) {
                let is_work = view.iter().any(|v| v.state == PetState::Work);
                seen.push(view);
                if is_work {
                    break;
                }
            }
        }
        assert!(
            seen.iter().flatten().any(|v| v.state == PetState::Work),
            "seen: {seen:?}"
        );
    }

    #[test]
    fn writes_discovery_and_token_files() {
        let (port, token, dir) = start_test("files");
        let info: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.join("bridge.json")).unwrap()).unwrap();
        assert_eq!(info["port"].as_u64(), Some(port as u64));
        assert_eq!(info["version"].as_str(), Some(PROTOCOL_VERSION));
        assert_eq!(token.len(), 64);
        assert!(token.chars().all(|c| c.is_ascii_hexdigit()));
    }
}
