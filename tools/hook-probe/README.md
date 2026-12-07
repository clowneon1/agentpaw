# Hook probe

Checks which Claude Code hook events fire on each v1 surface (CLI, VS Code extension, Antigravity extension). See `docs/PROTOCOL.md` section "Hook test".

- `probe.js` appends one JSON line per hook call to `~/.agentpaw/hook-probe.jsonl`.
- It logs event name, tool name, session id, the input's field names, and the entrypoint env var. No prompt or tool content.
- Install only with consent. It goes into `~/.claude/settings.json` (backed up first) or a project `.claude/settings.json`.

Hook config to paste (the surface label is set per run):

    "hooks": {
      "SessionStart":  [{ "hooks": [{ "type": "command", "command": "node \"D:/xwork/projects/desktop-pet/tools/hook-probe/probe.js\" cli" }] }],
      "PreToolUse":    [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node \"D:/xwork/projects/desktop-pet/tools/hook-probe/probe.js\" cli" }] }],
      "PostToolUse":   [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node \"D:/xwork/projects/desktop-pet/tools/hook-probe/probe.js\" cli" }] }],
      "Stop":          [{ "hooks": [{ "type": "command", "command": "node \"D:/xwork/projects/desktop-pet/tools/hook-probe/probe.js\" cli" }] }]
    }

The surface label ("cli", "vscode", "antigravity") is the only thing that changes between tests.
