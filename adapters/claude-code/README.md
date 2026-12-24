# Claude Code adapter

The adapter is the app itself. Claude Code runs `agentpaw hook --source claude-code` for each
hook event; the app reads the event from stdin and sends one Pet Bridge Protocol event to the
running pet. The code is `app/src-tauri/src/hook.rs`, and the install and removal of the hooks
is `app/src-tauri/src/hooks.rs` (Settings, Hooks tab). The `/hatch` and `/release` commands come
with the hooks (`app/src-tauri/src/commands.rs`).

The event mapping is in `docs/PROTOCOL.md` section 4.2. No Node install is needed.
