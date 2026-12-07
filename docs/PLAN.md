# Desktop Pet — Product Plan (Windows first)

Working name: **TBD**. A floating desktop companion (a white Japanese cat to start) that reacts to what your AI coding agents are doing. Built with Tauri 2 (Rust + React). Windows first.

## Decision log

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-12-07 | The pet window is character-sized (256×256 px), not full screen. The pet moves by moving this window. | A full-screen overlay needs whole-window click-through switching and blocks input. A small window is simpler and cheaper. Clicks on the transparent margin are a known gap, to be fixed later with a Windows region clip. |

## 0. v1 scope (locked)

v1 supports **Claude only**, on three surfaces:

1. **Claude Code CLI** (terminal)
2. **Claude Code extension in VS Code**
3. **Claude Code extension in Antigravity IDE** (VS Code-based)

Out of v1: the Claude chat desktop app, Codex, Cursor, Copilot, Gemini CLI, and Antigravity's own agent hooks. Those come after v1, in the order decided then.

Status of each surface:
- CLI: hooks documented; not yet tested on this machine.
- VS Code extension: expected to share `~/.claude/settings.json` hooks; to verify.
- Antigravity extension: unverified. Claude Code extension behaviour inside Antigravity (install, hook firing) needs a test. Antigravity's own agent hooks are not used in v1.

## 1. Goals

- A pet that floats on screen, can be dragged, and shows expressions and interactions (click, hover, sleep, walk).
- The pet reacts to agent activity: thinking, working, waiting for you, success, error.
- One integration at a time, starting with **Claude** (Claude Code CLI and the VS Code extension). Then other agents and apps.
- A small, public **connection protocol** so any tool can drive the pet once it can send an event.

Non-goals for v1: a pet marketplace, accounts, cloud sync, perching on arbitrary UI elements, macOS/Linux builds.

## 2. Scope by milestone

| Milestone | Deliverable | Rough effort (solo, part-time) |
|---|---|---|
| M0 | Art bible, sprite spec, first cat sprite sheet | 2–4 weeks (art-dependent) |
| M1 | Transparent always-on-top overlay: renders sprite, drag, click-through outside the cat, tray icon, quit | 2–3 weeks |
| M2 | Local bridge: HTTP endpoint on 127.0.0.1, token auth, state machine with priorities and timeouts | 1–2 weeks |
| M3 | Claude adapter: a hook installer and an emit helper, so Claude Code CLI and the VS Code extension drive the pet | 1–2 weeks |
| M4 | Interactions: click reactions, hover, sleep after idle, walk along the taskbar, expression changes | 2–3 weeks |
| M5 | Second adapter (generic CLI/SDK, then Codex or Cursor) to prove the protocol is not Claude-specific | 1–2 weeks |
| M6 | Packaging: signed installer, auto-update, settings (size, position, mute, pet picker) | 2–3 weeks |

Rough total: 3–4 months part-time for a public Windows v1. These are estimates, not commitments.

## 3. The cat: art plan

**Character:** a white Japanese cat (for example a Japanese Bobtail or a maneki-neko-inspired design). Original design, no copied characters, so we can ship it without IP questions.

**Format:** the Petdex-compatible package so the cat can join that ecosystem later:
- `pet.json` (metadata, states, frame size)
- `spritesheet.webp`: 8 columns × 9 rows, 192 × 208 px per frame

**States to draw (one row each, minimum set for v1):**

| Row | State | Used when |
|---|---|---|
| 0 | idle | default, blinks occasionally |
| 1 | walk-left | wandering |
| 2 | walk-right | wandering |
| 3 | think | agent is reasoning |
| 4 | work | agent is running tools or editing |
| 5 | wait | agent needs your input or permission |
| 6 | success | task finished |
| 7 | error | a tool or command failed |
| 8 | sleep | no activity for a long time |

**Expressions and interactions (v1 extras, drawn as extra frames or rows later):** happy, surprised, smug, sad, love (on click), grabbed (while dragged), sleepy yawn, startled (on hover).

**Art pipeline options:**
1. Hand-draw from a reference sheet (best quality, slowest).
2. Generate concepts with an image model, then clean and hand-fix every frame so the animation is consistent. Generated art alone usually fails at frame-to-frame consistency.
3. Commission an artist with this spec.

Decision needed: which of the three. Option 2 or 3 is the realistic path for a consistent sprite sheet.

## 4. Architecture

```
 Claude Code CLI / VS Code extension        Other agents / apps
        │ hooks (SessionStart, PreToolUse,        │ any HTTP/CLI emitter
        │ PostToolUse, Stop, Notification…)        │
        ▼                                          ▼
 ┌────────────────────────────────────────────────────────┐
 │ petbridge emit (tiny CLI)  →  POST http://127.0.0.1    │
 │                                :PORT/v1/event (token)  │
 └────────────────────────────────────────────────────────┘
                        │
                        ▼
 ┌────────────────────────────────────────────────────────┐
 │ Tauri app                                              │
 │  • Rust: bridge server, state machine, timers, tray    │
 │  • Window: transparent, always-on-top, click-through   │
 │    except the cat, drag, sprite renderer (React)       │
 └────────────────────────────────────────────────────────┘
```

- **Bridge** lives in the Tauri Rust process, so users don't need Node or Bun installed.
- **State machine** keeps one current state per session, with priorities (for example `error` beats `work`) and timeouts (`success` returns to `idle` after a few seconds).
- **Protocol** is defined in [PROTOCOL.md](PROTOCOL.md).

## 5. Security and privacy

- Listens on 127.0.0.1 only. Never on 0.0.0.0.
- Every request needs a per-user token, stored in a file readable only by the current Windows user. Browsers can't read that file, so a website can't forge events.
- Rate limit and body size limit, like the sidecar in the AgentPets desktop repo.
- The pet receives only state names and timestamps. It never reads prompts, code, or file contents. Adapters must send only the event fields in PROTOCOL.md.
- Installing hooks edits `~/.claude/settings.json`. Do this only with explicit consent, back up the file first, and provide an uninstall command.

## 6. Open decisions

1. **Name** for the product and the cat.
2. **Art route** (hand, generate-and-fix, or commission).
3. **Claude Desktop app support:** I haven't verified that the Claude chat desktop app exposes hooks. Claude Code CLI and the VS Code extension are the confirmed targets for M3. The chat app may need an MCP-based approach, to be checked before we promise it.
4. **Distribution:** direct download only, or the Microsoft Store as well.
5. **Pet format:** Petdex-compatible from day one, or our own format with an export.

## 7. Risks

- **Art consistency** is the biggest schedule risk.
- **Hook behavior** may change in Claude Code. Pin to documented hook events and test on each release.
- **Windows signing** (SmartScreen warnings) needs a certificate from the start.
- **Click-through hit testing** for a transparent window needs careful work so the cat is clickable and everything else is not.
