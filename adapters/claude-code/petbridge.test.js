// Run: node --test adapters/claude-code/petbridge.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn, spawnSync } = require("child_process");
const { toPbpEvent, readDiscovery, emit } = require("./petbridge.js");

const SCRIPT = path.join(__dirname, "petbridge.js");
const TOKEN = "a".repeat(64);

function tempDir(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `petbridge-${name}-`));
  return dir;
}

/** Fake bridge: checks the bearer token and answers with the given status. */
function fakeBridge({ status = 202, hang = false } = {}) {
  const received = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({
        method: req.method,
        url: req.url,
        auth: req.headers.authorization,
        body,
      });
      if (hang) return; // never answer
      if (req.headers.authorization !== `Bearer ${TOKEN}`) {
        res.writeHead(401).end();
        return;
      }
      res.writeHead(status).end('{"accepted":1}');
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port, received });
    });
  });
}

function writeDiscovery(dir, port, token = TOKEN) {
  fs.writeFileSync(path.join(dir, "bridge.json"), JSON.stringify({ port, pid: 1, version: "0.1" }));
  fs.writeFileSync(path.join(dir, "token"), token);
}

const HOOK_PRE_TOOL = {
  hook_event_name: "PreToolUse",
  session_id: "sess-1",
  tool_name: "Bash",
  tool_input: { command: "rm -rf secret" },
  cwd: "d:/x",
  transcript_path: "C:/x/t.jsonl",
};

test("maps Claude hook events to PBP events", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  assert.equal(toPbpEvent({ hook_event_name: "SessionStart", session_id: "s" }, "claude-code", now).event, "session.start");
  assert.equal(toPbpEvent({ hook_event_name: "UserPromptSubmit", session_id: "s" }, "claude-code", now).event, "prompt.submit");
  assert.equal(toPbpEvent({ hook_event_name: "PostToolUse", session_id: "s", tool_name: "Edit" }, "claude-code", now).event, "tool.end");
  assert.equal(toPbpEvent({ hook_event_name: "Notification", session_id: "s" }, "claude-code", now).event, "wait.input");
  assert.equal(toPbpEvent({ hook_event_name: "Stop", session_id: "s" }, "claude-code", now).event, "task.end");
  assert.equal(toPbpEvent({ hook_event_name: "SessionEnd", session_id: "s" }, "claude-code", now).event, "session.end");
});

test("sends only event, session, source, project name, tool name and timestamp", () => {
  const ev = toPbpEvent(
    { ...HOOK_PRE_TOOL, cwd: "d:\\xwork\\projects\\desktop-pet" },
    "claude-code",
    new Date("2026-12-07T10:00:00Z"),
  );
  assert.deepEqual(ev, {
    v: "0.1",
    source: "claude-code",
    session: "sess-1",
    event: "tool.start",
    ts: "2026-12-07T10:00:00.000Z",
    project: "desktop-pet",
    tool: "Bash",
  });
  assert.ok(!JSON.stringify(ev).includes("rm -rf"), "tool input must not be forwarded");
  assert.ok(!JSON.stringify(ev).includes("xwork"), "full path must not be forwarded");
});

test("project is the last folder name for Windows and POSIX paths; missing cwd omits it", () => {
  const base = { hook_event_name: "Stop", session_id: "s" };
  assert.equal(toPbpEvent({ ...base, cwd: "C:\\a\\my-app\\" }, "claude-code").project, "my-app");
  assert.equal(toPbpEvent({ ...base, cwd: "/home/me/site" }, "claude-code").project, "site");
  assert.equal(toPbpEvent(base, "claude-code").project, undefined);
  assert.equal(toPbpEvent({ ...base, cwd: 42 }, "claude-code").project, undefined);
});

test("Notification forwards no message text", () => {
  const ev = toPbpEvent(
    { hook_event_name: "Notification", session_id: "s", cwd: "/x/app", message: "secret prompt" },
    "claude-code",
  );
  assert.equal(ev.event, "wait.input");
  assert.ok(!JSON.stringify(ev).includes("secret"), "notification message must not be forwarded");
});

test("task.end carries status ok; unmapped hooks and missing session return null", () => {
  assert.equal(toPbpEvent({ hook_event_name: "Stop", session_id: "s" }, "claude-code").status, "ok");
  assert.equal(toPbpEvent({ hook_event_name: "PreCompact", session_id: "s" }, "claude-code"), null);
  assert.equal(toPbpEvent({ hook_event_name: "Stop" }, "claude-code"), null);
});

test("readDiscovery returns null when the pet is not running", () => {
  assert.equal(readDiscovery(tempDir("none")), null);
});

test("readDiscovery rejects a token of the wrong length", () => {
  const dir = tempDir("badtoken");
  writeDiscovery(dir, 1234, "short");
  assert.equal(readDiscovery(dir), null);
});

test("emit posts the event with the bearer token and resolves true on 202", async () => {
  const bridge = await fakeBridge();
  const dir = tempDir("ok");
  writeDiscovery(dir, bridge.port);
  const sent = await emit(JSON.stringify(HOOK_PRE_TOOL), "claude-code", dir);
  bridge.server.close();

  assert.equal(sent, true);
  assert.equal(bridge.received.length, 1);
  const req = bridge.received[0];
  assert.equal(req.method, "POST");
  assert.equal(req.url, "/v1/event");
  assert.equal(req.auth, `Bearer ${TOKEN}`);
  assert.equal(JSON.parse(req.body).event, "tool.start");
});

test("emit resolves false when the bridge refuses the token", async () => {
  const bridge = await fakeBridge();
  const dir = tempDir("wrongtoken");
  writeDiscovery(dir, bridge.port, "b".repeat(64));
  const sent = await emit(JSON.stringify(HOOK_PRE_TOOL), "claude-code", dir);
  bridge.server.close();
  assert.equal(sent, false);
});

test("emit gives up quickly when the bridge does not answer", async () => {
  const bridge = await fakeBridge({ hang: true });
  const dir = tempDir("hang");
  writeDiscovery(dir, bridge.port);
  const started = Date.now();
  const sent = await emit(JSON.stringify(HOOK_PRE_TOOL), "claude-code", dir);
  bridge.server.close();
  bridge.server.closeAllConnections();
  assert.equal(sent, false);
  assert.ok(Date.now() - started < 1000, "must not block the agent");
});

test("CLI exits 0 silently when the pet is not running", () => {
  const dir = tempDir("cli-none");
  const started = Date.now();
  const result = spawnSync(process.execPath, [SCRIPT, "emit", "--source", "claude-code"], {
    input: JSON.stringify(HOOK_PRE_TOOL),
    env: { ...process.env, APPDATA: dir },
    encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.ok(Date.now() - started < 2000);
});

test("CLI sends the event to a running bridge", async () => {
  const bridge = await fakeBridge();
  const appdata = tempDir("cli-ok");
  const dir = path.join(appdata, "agentpaw");
  fs.mkdirSync(dir);
  writeDiscovery(dir, bridge.port);
  const result = await new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, "emit", "--source", "claude-code"], {
      env: { ...process.env, APPDATA: appdata },
    });
    child.stdin.end(JSON.stringify(HOOK_PRE_TOOL));
    child.on("exit", (code) => resolve(code));
  });
  bridge.server.close();
  assert.equal(result, 0);
  assert.equal(bridge.received.length, 1);
});
