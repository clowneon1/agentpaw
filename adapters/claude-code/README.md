# Claude Code adapter

Maps Claude Code hook events to Pet Bridge Protocol events. Covers the Claude Code CLI and the Claude Code extension in VS Code and Antigravity IDE (v1).

Planned contents:
- `hooks.json` template: hook events to `petbridge emit` calls
- Installer: merges hooks into `~/.claude/settings.json` with a backup and consent prompt
- Uninstaller: restores the backup and removes only our entries

See `docs/PROTOCOL.md` section 4.2 for the event mapping. Not implemented yet.
