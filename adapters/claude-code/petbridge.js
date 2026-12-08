#!/usr/bin/env node
// petbridge: sends one Pet Bridge Protocol event from a Claude Code hook.
// Hook command: node petbridge.js emit --source claude-code
// Reads the hook JSON from stdin. Sends only the event type, session id and tool name.
// Never forwards tool input, tool output, prompts or assistant messages.
// Fails open: exits 0 silently if the pet is not running or the call fails.
const fs = require("fs");
const path = require("path");
const http = require("http");

const HOOK_TO_PBP = {
  SessionStart: "session.start",
  UserPromptSubmit: "prompt.submit",
  PreToolUse: "tool.start",
  PostToolUse: "tool.end",
  Notification: "wait.input",
  Stop: "task.end",
  SessionEnd: "session.end",
};

const SEND_TIMEOUT_MS = 80;
const HARD_EXIT_MS = 300;

const MAX_PROJECT = 64;

/** Last folder name of the working directory only. Never the full path. */
function projectName(cwd) {
  if (typeof cwd !== "string") return "";
  const last = cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "";
  return last.slice(0, MAX_PROJECT);
}

/** Maps a Claude Code hook input to a PBP event. Returns null for hooks we don't map. */
function toPbpEvent(hook, source, now = new Date()) {
  const event = HOOK_TO_PBP[hook.hook_event_name];
  if (!event || !hook.session_id) return null;
  const pbp = {
    v: "0.1",
    source,
    session: String(hook.session_id),
    event,
    ts: now.toISOString(),
  };
  const project = projectName(hook.cwd);
  if (project) pbp.project = project;
  if ((event === "tool.start" || event === "tool.end") && hook.tool_name) {
    pbp.tool = String(hook.tool_name);
  }
  if (event === "task.end") pbp.status = "ok";
  return pbp;
}

/** Reads the port and token the bridge wrote. Returns null if the pet isn't running. */
function readDiscovery(dir) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(dir, "bridge.json"), "utf8"));
    const token = fs.readFileSync(path.join(dir, "token"), "utf8").trim();
    if (!Number.isInteger(info.port) || token.length !== 64) return null;
    return { port: info.port, token };
  } catch {
    return null;
  }
}

/** POSTs one event. Resolves true only on 202. Never rejects. */
function send(conn, body, timeoutMs = SEND_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: conn.port,
        path: "/v1/event",
        method: "POST",
        timeout: timeoutMs,
        headers: {
          Authorization: `Bearer ${conn.token}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 202);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.end(body);
  });
}

function appDataDir() {
  return path.join(process.env.APPDATA || "", "agentpaw");
}

/** Full path: hook JSON text in, event sent to the bridge. Returns true if sent. */
async function emit(hookText, source, dir = appDataDir()) {
  let hook;
  try {
    hook = JSON.parse(hookText);
  } catch {
    return false;
  }
  const pbp = toPbpEvent(hook, source);
  if (!pbp) return false;
  const conn = readDiscovery(dir);
  if (!conn) return false;
  return send(conn, JSON.stringify(pbp));
}

module.exports = { HOOK_TO_PBP, toPbpEvent, readDiscovery, send, emit };

if (require.main === module) {
  const args = process.argv.slice(2);
  const sourceIndex = args.indexOf("--source");
  const source = sourceIndex >= 0 && args[sourceIndex + 1] ? args[sourceIndex + 1] : "claude-code";

  // Safety net: never hold up the agent, even if stdin misbehaves.
  setTimeout(() => process.exit(0), HARD_EXIT_MS).unref();

  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", async () => {
    try {
      await emit(input, source);
    } catch {
      // fail open
    }
    process.exit(0);
  });
}
