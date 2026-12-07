# Desktop Pet

A floating desktop companion for Windows that reacts to Claude Code activity. v1 covers the Claude Code CLI and the Claude Code extension in VS Code and Antigravity IDE.

Status: **early setup. Not usable yet.**

## Layout

```
desktop-pet/
├── docs/              Product plan and protocol spec
│   ├── PLAN.md        Scope, art plan, milestones, risks
│   └── PROTOCOL.md    Pet Bridge Protocol (how tools talk to the pet)
├── protocol/          Protocol schemas and test fixtures (later)
├── adapters/
│   └── claude-code/   Hook installer and event mapping for Claude Code (later)
├── app/               Tauri 2 app: Rust bridge + React pet UI (later)
├── tools/             Dev scripts, such as placeholder sprite generation
└── dev-assets/        Local placeholder art. Not for distribution.
```

## Development

Requirements (Windows):
- Node.js 20+ and npm
- Rust (stable) with the MSVC toolchain
- WebView2 runtime (preinstalled on most Windows 11 machines)
- Bun (optional, for scripts)

The app itself is not scaffolded yet. The next step is `app/` with a Tauri 2 project.

## Ground rules

- **Dev art is placeholder.** Anything in `dev-assets/` is for local use only. Replace it before any public release, and don't ship it.
- **Localhost only.** The bridge listens on 127.0.0.1 and needs a token. See `docs/PROTOCOL.md`.
- **No prompt or code data.** Adapters send state names and tool names only.
- **Hook installs need consent.** Anything that edits `~/.claude/settings.json` backs it up first and offers an uninstall.
