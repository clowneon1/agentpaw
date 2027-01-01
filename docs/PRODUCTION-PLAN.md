# Production plan

Status: draft, 2026-12-08. Owner: clowneon1. Works on `develop` until v1 (see CLAUDE.md).
Related: [HANDOFF.md](HANDOFF.md), [PROTOCOL.md](PROTOCOL.md), [ATTENTION.md](ATTENTION.md),
[ANIMATION.md](ANIMATION.md), [SETTINGS-UI.md](SETTINGS-UI.md).

## Direction

A desktop pet per project. Each pet shows what Claude Code is doing in that project, can be
clicked for a summary, and is set up by the user: avatar, animation sheet, timings, and hook
installation. The seven pet states and the hook-to-state mapping stay fixed in code. What the
user controls is the look (which sheet and which rows show each state) and the behaviour
(timings, reminders, windows).

## Current vs target

| Area | Today | Target (v1) |
| --- | --- | --- |
| Pet states | 7 fixed in Rust (`PetState`) | Same 7, fixed |
| Hook → state | Fixed in `hook.rs` and `effect_for` | Same, fixed. Install/remove from the app |
| Avatar | Mochi by default, Slime and Clad built in, imported and self-made characters | Choose an avatar folder: `pet.json` + 8×9 sheet, checked on import |
| Rows per state | Hardcoded in `petStates.ts` (`ANIMS`) | Per-state row, start, frames, fps, edited in a settings window with a sheet preview |
| Timings | Constants in `config.ts`, `config.rs`, `bridge.rs`; rebuild to change | `settings.json`, validated, editable in the app, with reset to defaults |
| Windows | One window per hatched project (max 8); no close | One starter pet for every project without its own; one pet per project, hatched with `/hatch`, from Settings or `agentpaw hatch`; remember positions; keep on screen across monitors |
| Menus | Right-click on the pet (test actions in debug builds only) | Tray icon menu (Settings, Quit) and pet menu (Settings, Hatch / Release) |
| Settings window | None | Tabs: Pet (avatar), Poses, Timings, Hooks, About |
| Summary text | `project: status`, tool name only | Keep. Add per-session counts for the summary |
| Reminders | Designed in ATTENTION.md, not built | Stand-up, water, touch grass, each configurable and off by default until chosen |
| Hook install | Node script with dry run, now removed | Same logic in the app, with a consent step and a backup shown in the UI |
| Tracking | None; bridge keeps state in memory | Per-project counts and timestamps in a local file. Never prompt or tool content |
| Accessibility | Not handled | Reduced-motion setting (ANIMATION.md), labels for the pet and its bubble |
| Testing | Rust and Node unit tests; no UI tests | Same, plus a manual smoke checklist per release. Browser UI tests need approval |
| Packaging | `tauri dev` only; no release build checked | Release build checked on Windows, autostart option, versioned installer |

## Principles

- **Privacy:** no prompts, tool inputs or outputs, messages, or file contents leave the
  helper. Only event names, session ids, tool names, folder names, and the name (not path) of a file being read or edited or a web host. Local files only.
- **Local only:** the bridge listens on 127.0.0.1 with a bearer token. The only network calls are the
  avatar gallery's (`gallery.rs`): one fixed GitHub repo, only when the user opens it.
- **Fail open:** if the bridge, settings file or sheet is broken, the pet still runs with
  defaults and says so in the settings window.
- **Fixed where it matters:** states and hook mapping are code, so the pet's meaning stays
  the same for every user. Looks and timings are user settings.

## Milestones

Each milestone ships with tests, passes `cargo test`, `npm test` for the Node suites and
`npm run build`, and is pushed to `develop`.

### M1 — Settings foundation
Status: done. Settings file, validation, get/save commands, and every timing (bridge and UI) read from settings, applied without restart. Rust 44 tests, Node 51 tests pass.

- `settings.json` in `%APPDATA%\agentpaw`, with defaults, validation, and safe fallback.
- Timings read from settings in Rust (idle sleep, state timeouts) and the frontend.
- Commands: `get_settings`, `save_settings`. Changes apply without restart.
- Tests: load defaults, reject bad values, keep unknown keys out, round-trip.

### M2 — Avatar and pose editor
Status: data side done. Avatar import (file picker, PNG/WebP header check, 8x9 grid check, copy into the avatars folder), avatar list and sheet preview data, per-state poses validated and applied to the pet. The settings window and the preview grid come in M3. Rust 64 tests, Node 52 tests pass.

- Avatar folder: `pet.json` plus a sheet image. Sheet must be 8 columns × 9 rows (frame size
  taken from the image size, must divide evenly).
- Bundled cat is the default avatar and cannot be deleted.
- Per-state pose: row, start column, frame count, fps. Defaults from `petStates.ts`.
- Preview grid of the whole sheet; click a cell to set a row and column.
- Tests: sheet validation, pose validation (start + frames ≤ 8, row 0–8), default fallback.

### M3 — Tray and settings window
Status: built, not yet checked on screen. Tray icon (Settings, Quit), Settings item in the pet menu in every build, settings window with Pet (avatar list, import, preview), Poses (state list, row/start/frames/speed, sheet grid click-to-pick, live pose preview, reset), Timings and About tabs. Hooks tab: install or remove the seven hooks for the user account or one project folder. Preview first, consent tick, backup kept. The hook command is now the app itself (`agentpaw.exe hook --source claude-code`), so Node is not needed on the user machine. Older installs that ran petbridge.js are replaced on the next install. Rust 74 tests, Node 60 tests pass; npm run build passes.

- Tray icon: Settings, Quit. Pet menu: Settings, Hatch a pet for <project> / Release this pet (debug test actions stay in
  debug builds).
- Settings window with tabs: Pet, Poses, Timings, Hooks, About.
- Hooks tab shows install status and runs the same install/remove logic, after a confirm step
  that shows the backup path.

### M4 — Project windows
Status: built, not yet checked on screen. Each pet remembers its window position (placements.json, written when a pet is hatched, released, closed or on app exit). A saved spot that is no longer on a monitor moves to the first monitor. The layout is checked every 3 seconds; when a monitor is added, removed or moved, pets that are off screen are moved back. No pet shows until one is hatched with `agentpaw hatch` (one per project, named Flora unless named). Settings lists every pet with its name (editable) and a Release button for hatched pets. The cap is the Pet tab setting Most project pets (1 to 16, default 8). Rust 83 tests, Node 62 tests pass; npm run build passes.

- Hide and restore a project's pet. Remember each window's position per project.
- Clamp positions to a visible monitor after display changes. (Built: checked every 3 seconds.)
- Lift the 8-window cap to a setting, default 8.

### M5 — Reminders
Status: not built. After v1 (decided 2026-12-16).

- Stand-up, water and touch-grass reminders as specified in ATTENTION.md. Off until the user
  turns them on. Intervals configurable in the Timings tab.

### M6 — Tracking
Status: not built.

- Per-project counts (tools run, tasks finished, waits) and daily totals, kept in a local file.
- Shown in the summary and in a small stats view. Counts only, no content.

### M7 — Release
Status: partly built. Reduced motion follows the Windows setting (no hops or pulsing). Start with Windows is a toggle on the General tab (current user's Run key, no admin). Production defaults: sleep after 10 min, nudge after 15 min, at most every 30 min. Tray tooltip summarises what needs you. Release build checked: `npm run tauri build -- --bundles nsis` builds with no warnings and makes `agentpaw_0.1.0_x64-setup.exe`; the release binary relays hook events. Version 0.1.0 shows on the About tab. 2026-12-16: the installer was rebuilt with the new look and the three characters (11.3 MiB), and the scripted smoke checks pass on that build (not yet on an installed copy). Still to do: the checks by hand below, and code signing. The licence is MIT.

- Reduced-motion setting from ANIMATION.md.
- Release build checked on Windows. Autostart option. Installer and version number.
- Manual smoke checklist (below), run before each release.

## Smoke checklist (per release, on the installed build)

**By script:** `node tools/smoke/smoke.mjs "$env:LOCALAPPDATA/agentpaw/agentpaw.exe"`.
It drives the installed app's real windows and hook command, in a data folder of its own. Last run
2026-12-25, on the installed build in the release workflow: 27 of 27 passed. The release workflow runs it too. The numbers are the ones it prints.

1. Starts with no pet window.
2. A second copy exits without opening anything.
3. A hatched pet thinks, works (naming the file, never its folder), finishes and goes idle.
4. A click while working shows the summary and she reacts. Held, she is picked up until you let go, then lands. Clicked far too much, she is worn out for a moment. Failed commands make her wince, and the third brings comfort.
5. A changed timing applies without a restart. 7. It is saved to `settings.json`.
6. A bad sheet is refused with a reason; a good one is saved and used.
9. Hooks: eight in the preview, a backup, other settings kept, the installed command reaches the pet without Node, and removal leaves nothing.
10. No pet for a project until it is hatched: from the terminal, from an active project in Settings, or by folder. A second pet is refused. Release closes the window and the app keeps running.
11. A moved pet comes back to its spot after a restart.
13. Start with Windows adds and removes its Run entry.
14. With Windows animation effects off, the app draws no movement.
15. About shows the installer's version.
16. The theme reaches the Settings and pet windows, follows the system setting while running (simulated), and the pet window stays see-through.
17. Only the pet's own pixels take the mouse; clicks beside it reach what is behind.
18. A menu longer than the window scrolls.
19. Poses lists all 36 actions and previews them.
20. Sounds are off at first; turned on, one plays when Claude needs you.
25. A dot on About for a newer version, and on Hooks when the installed hooks miss a new one.
26. A hidden pet stays away for the rest of the task, and comes back with the next prompt or when Claude needs you.

**By hand:**

- [ ] Tray: the icon shows the logo, the tooltip names what is waiting or working, every menu item works, and Quit leaves no process and frees port 47821.
- [ ] Settings › Hatch a pet › Choose project folder… opens the folder picker and hatches that folder.
- [ ] Hooks installed for your account, then a new Claude Code session moves its pet.
- [ ] Drag a pet: she hangs, then lands where you let go. Leave her idle: she sometimes takes a walk.
- [ ] The egg, the bubble and the right-click menu look right. Nothing is cut off.
- [ ] Unplug a monitor with a pet on it: she moves back on screen within a few seconds.
- [ ] Start with Windows on, sign out and in: she is there.

## Decisions (answered)

1. **Avatar import:** file picker (`tauri-plugin-dialog`).
2. **Hook install:** written from Rust, so Node is not needed on the user's machine.
3. **Project window cap:** 8 by default, configurable in settings.
4. **Tracking storage:** plain JSON per project.

## Not in v1
- Publishing avatars from the app. (Added after v1: a gallery to download them.)
- Network features other than that gallery.
- Approval actions from the pet (decided earlier: summary and alert only).
- Changing the seven states or the hook mapping.
