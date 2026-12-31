# Pet Bridge Protocol (PBP) — draft v0.1

A small, local protocol that lets any tool tell the desktop pet what is happening. The pet is a dumb renderer. Adapters translate their own events into PBP events.

## 1. Transport

- **HTTP/1.1 JSON** to `http://127.0.0.1:<port>/v1/...`. Default port `47821`, configurable. If the port is busy, the app tries the next few and writes the one it used to the discovery file.
- **Discovery file:** `%APPDATA%\<app>\bridge.json` containing `{ "port": 47821, "pid": 1234, "version": "0.1" }`. Adapters read this to find the port.
- **Auth:** `Authorization: Bearer <token>`. The token is random (32 bytes, hex), created on first run, stored in `%APPDATA%\<app>\token`, readable only by the current Windows user (ACL restricted to that user).
- **Bind:** 127.0.0.1 only.
- Requests without a valid token get `401`. Unknown paths get `404`.

## 2. Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/v1/health` | Returns `{ "ok": true, "version": "0.1" }`. No token needed. |
| `POST` | `/v1/event` | Send one event. Requires token. |
| `POST` | `/v1/events` | Send a batch (array of events). Requires token. |
| `GET` | `/v1/state` | Current pet state per session (for debugging). Requires token. |
| `POST` | `/v1/hatch` | agentpaw only, not part of the event protocol. `{ "project": "api", "hatch": true, "name": "Mochi", "avatar": "penguin" }` gives a project its own pet (`name` and `avatar` are optional). If it has one, the pet takes the name or avatar given, or waves. `"hatch": false` releases it. The reply's `message` says what was done; an unknown avatar, no room for another pet, or nothing to release is a 400 with the reason in `error`. Project `*` is the starter pet, which shows every project without its own pet. Used by `agentpaw hatch` / `agentpaw release`. Requires token. |
| `POST` | `/v1/say` | agentpaw only. `{ "text": "Hi!", "project": "" }` makes a pet wave and show the text (max 80 chars) for 6 s; `project` "" (or missing) is every pet. Used by `agentpaw say`. Requires token. |

## 3. Event schema

```json
{
  "v": "0.1",
  "source": "claude-code",
  "session": "b3f1c2…",
  "event": "tool.start",
  "ts": "2026-12-07T10:15:02Z",
  "tool": "Edit",
  "status": "ok"
}
```

| Field | Required | Notes |
|---|---|---|
| `v` | yes | Protocol version. The app rejects major versions it doesn't know. |
| `source` | yes | Adapter name, lowercase slug: `claude-code`, `codex`, `cursor`, `cli`, … |
| `session` | yes | Opaque ID for one agent session. Used to keep separate sessions apart. |
| `event` | yes | One of the event types below. |
| `ts` | no | ISO 8601 UTC. If missing, the app uses its own clock. |
| `project` | no | Last folder name of the folder the session started in (Claude Code's `CLAUDE_PROJECT_DIR`, else the hook's `cwd`), for example `desktop-pet`, max 64 chars. Never the full path. A session keeps its first project. Used in the summary line, for example "desktop-pet: needs your input". |
| `tool` | no | Tool name only (for example `Edit`, `Bash`). Never arguments. |
| `target` | no | What the tool works on, for the bubble ("editing App.tsx"): a file's name for Read, Edit, MultiEdit, Write and NotebookEdit, or the host for WebFetch. Max 40 chars. For Bash and PowerShell, Claude's description of the command, max 55 chars, only if the user turned on `showCommandDescriptions` (off by default). Never a folder path, command, search pattern or file contents. |
| `status` | no | `ok` or `error`. Used with `tool.end` and `task.end`. |
| `message` | no | Short label, max 80 chars. Shown only if the user enables bubbles. Never code, prompts, or file contents. |

### Event types → pet states

| Event | Meaning | Pet state |
|---|---|---|
| `session.start` | Agent session began | `idle` (wave once) |
| `prompt.submit` | User sent a prompt | `think` |
| `tool.start` | Agent started a tool | `work` |
| `tool.end` | Tool finished | `work`, also with `status: error`: the pet winces for a moment, with no alert |
| `wait.input` | Agent needs user input or permission | `wait` |
| `task.end` | Task finished | `success` (then `idle`) |
| `error` | Something failed | `error` |
| `session.end` | Session closed | `sleep` after a delay, or remove the session |

### State priority

When several sessions are active, the pet shows the highest-priority state:

`error` > `wait` > `work` > `think` > `success` > `idle` > `sleep`

Timeouts: `success` and `error` return to the previous state after 4 seconds. `work` and `think` last until `task.end` (Claude's Stop hook). A long tool call or a long think sends no event for minutes and must not end them. Only a session with no event at all for the silent-work time (`silentWorkSecs`, default 10 minutes) returns to `idle`: a crashed session, or one interrupted with Esc, which sends no Stop. `SubagentStop` is not a done signal and is not mapped.

## 4. Adapters

An adapter is anything that emits PBP events. Each is small and separate from the pet app.

### 4.1 `petbridge` CLI (the generic adapter)

Not built yet. Claude Code uses its own relay (section 4.2). The generic command below is the plan for other tools.

```
petbridge emit --source my-tool --session abc --event task.end --status ok
```

Any script, build tool, or agent that can run a command can use this. The CLI reads the discovery file and token, sends the event, and exits. It must finish in under 100 ms and must never block the caller if the pet isn't running (exit 0 silently).

### 4.2 Claude Code adapter (M3)

Built as `agentpaw hook --source claude-code` (`app/src-tauri/src/hook.rs`). The app installs it as the hook command; no Node needed.

Claude Code runs hook commands at lifecycle points and passes event data as JSON on stdin. The adapter maps hook events to PBP events:

| Claude Code hook | PBP event |
|---|---|
| `SessionStart` | `session.start` |
| `UserPromptSubmit` | `prompt.submit` |
| `PreToolUse` | `tool.start` (tool name only) |
| `PostToolUse` | `tool.end` |
| `PostToolUseFailure` | `tool.end` with `status: error`, or no status if the user stopped the tool |
| `Notification` | `wait.input` |
| `Stop` | `task.end` |
| `SessionEnd` | `session.end` |

- The installer adds these hooks to `~/.claude/settings.json`, with a backup of the original file and an explicit consent step.
- The hook command is `petbridge emit --source claude-code …`, with the session ID taken from the hook's input.
- The adapter reads only the event name, tool name and, for file and web tools, the file's name or URL host from the hook input. With `showCommandDescriptions` on, it also reads a shell command's description. It doesn't forward paths, commands, search patterns, tool output, or prompt text.
- It works for the CLI and, I expect, the VS Code extension, since both run Claude Code with the same settings. **To verify before M3:** that the VS Code extension reads `~/.claude/settings.json` hooks, and the exact hook input fields.

### 4.2a v1 surfaces

The Claude Code adapter covers three v1 surfaces. All three should use one installed hook set in `~/.claude/settings.json`:

| Surface | Expected hook path | Status |
|---|---|---|
| Claude Code CLI | `~/.claude/settings.json` hooks | **passed** (project-level hooks, 2026-12-07). `SessionStart`, `PreToolUse`, `PostToolUse`, `Stop` fire. `CLAUDE_CODE_ENTRYPOINT=cli` |
| Claude Code in VS Code | same settings file | **passed** (sessions `c20e96a8` and `488f99b2`, 2026-12-07). Ancestor check shows `Code.exe`. Same four events. `CLAUDE_CODE_ENTRYPOINT=claude-vscode`. Earlier sessions labelled "VS Code" ran under `Antigravity IDE.exe`, so ignore those. |
| Claude Code in Antigravity IDE | same settings file, via the Claude Code extension | **hooks fire** (session 12e664d2, 2026-12-07). Same four events. `CLAUDE_CODE_ENTRYPOINT=claude-vscode`, same env var names as VS Code, so host identity comes from the ancestor process check on SessionStart |

Confirmed hook input fields (names only, from the probe): `hook_event_name`, `session_id`, `cwd`, `transcript_path`, `permission_mode`. Tool events add `tool_name`, `tool_use_id`, `tool_input`. `PostToolUse` adds `tool_response` and `duration_ms`. `Stop` adds `last_assistant_message`. The adapter must not forward `tool_input`, `tool_response`, or `last_assistant_message`.

Antigravity's own `hooks.json` is not used in v1. If the Claude extension doesn't fire hooks inside Antigravity, the fallback is a second emitter for that surface, which we decide after the test.

### 4.3 Claude chat desktop app (out of v1)

The chat app may not run hooks at all. Options to check before promising support:
- An MCP server the chat app can call, which reports state. This depends on how the chat app uses tools, so it needs checking.
- Accept that this surface is out of scope for v1 if neither works.

### 4.4 Other agents (M5)

Codex, Cursor, Copilot, and Antigravity each need their own check: do they have hooks or an extension API, and what events they expose. Anything without hooks can still use `petbridge emit` from a wrapper script or a file watcher.

## 5. Behavior rules for the app

- **Never trust event content.** Only the fields above are used. Unknown fields are dropped.
- **Rate limit:** about 30 events per second with a burst of 60 per client. Beyond that, return `429`.
- **Body limit:** 16 KB per request, 64 KB per batch.
- **Idempotency:** events are applied in arrival order per session. Duplicates are harmless because states are idempotent.
- **Fail open for adapters:** if the pet isn't running, adapters exit silently. Agents must never wait on the pet.

## 6. Versioning

- `v` in each event and `version` in `/v1/health` use semver.
- Minor versions add optional fields and new event types. Adapters must ignore unknown event types.
- Major versions change the path (`/v2/...`) and can run side by side during migration.

## 7. Test plan

- Unit tests for the state machine (priority, timeouts, multi-session).
- Contract tests: a fixture file of PBP events, replayed against the bridge.
- Adapter test: a recorded Claude Code hook session replayed into the bridge, asserting the expected pet state sequence.
- Security tests: request without token → 401; request from non-loopback address → refused; oversized body → 413.
