// Hook probe: logs which Claude Code hook events fire and which input fields they carry.
// Logs event names, tool name, session id and the input's field names only.
// It never logs prompts, tool input, or tool output.
// Usage (from a hook command): node probe.js <surface-label>
const fs = require("fs");
const path = require("path");
const os = require("os");

const surface = process.argv[2] || "unknown";
const logFile = path.join(os.homedir(), ".agentpaw", "hook-probe.jsonl");

function ancestorExes() {
  try {
    const script =
      "$id=$PID; $out=@(); for($i=0;$i -lt 8 -and $id -gt 0;$i++){ $p=Get-CimInstance Win32_Process -Filter \"ProcessId=$id\" -ErrorAction SilentlyContinue; if(-not $p){break}; $out+=$p.Name; $id=$p.ParentProcessId }; $out -join ','";
    const out = require("child_process").execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { encoding: "utf8", timeout: 8000 },
    );
    return out.trim().split(",").filter(Boolean);
  } catch (e) {
    return ["error: " + e.message.split("\n")[0]];
  }
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let input = {};
  try {
    input = JSON.parse(raw || "{}");
  } catch (e) {
    input = { parse_error: true };
  }
  const entry = {
    ts: new Date().toISOString(),
    surface,
    event: input.hook_event_name ?? null,
    tool: input.tool_name ?? null,
    session_id: input.session_id ?? null,
    input_fields: Object.keys(input).sort(),
    entrypoint: process.env.CLAUDE_CODE_ENTRYPOINT ?? null,
    // Tells host apps apart when they share an entrypoint (Antigravity runs the VS Code extension).
    // Names only, no values, except TERM_PROGRAM which is a plain app name.
    term_program: process.env.TERM_PROGRAM ?? null,
    app_env_names: Object.keys(process.env)
      .filter((k) => /^(VSCODE_|ANTIGRAVITY|CURSOR_)/i.test(k))
      .sort(),
  };
  // Once per session: record ancestor process names (Windows). Names only.
  // This is what tells Antigravity.exe from Code.exe when the env vars match.
  if (input.hook_event_name === "SessionStart" && process.platform === "win32") {
    entry.ancestor_exes = ancestorExes();
  }

  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.appendFileSync(logFile, JSON.stringify(entry) + "\n");
});
