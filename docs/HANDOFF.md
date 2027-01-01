# Handoff: desktop pet (agentpaw)

Read this first when starting a new session in this folder.

## Where things are

- Repo: https://github.com/clowneon1/agentpaw (public since v1.0.0, with a cleaned history). Local folder: `D:\xwork\projects\desktop-pet`
- **Working branch: `develop`.** Use only this branch until the project is stable. No feature branches for now (see `CLAUDE.md`).
- `main` has PR #1 merged (bridge server, dev pet, hook test results). `develop` is ahead of it.
- Plan: `docs/PLAN.md` (scope, decision log, milestones)
- Protocol: `docs/PROTOCOL.md` (Pet Bridge Protocol v0.1, with hook test results)
- Attention and wellbeing design: `docs/ATTENTION.md` (design only, not built)
- UI design prompts: `docs/STITCH-PROMPT.md` (for the redesign; `docs/SETTINGS-UI.md` is the older proposal)
- Working rules: `CLAUDE.md`

## Locked decisions

- **D1:** the pet window is 256×256 for a medium pet; each pet has its own size (a slider in its menu, 50 to 200%, `petSize.ts`). It grows to the right only while the right-click menu is open.
- **v1 scope:** Claude Code only, in the CLI, VS Code and Antigravity. The hook test passed for all three. Everything else is out of v1.
- **Approvals:** the native Claude Code prompt stays. The pet shows a summary bubble and an action-required alert. No yes/no from the pet for now.
- **Art:** the default pet is Mochi, a chubby cat drawn by `tools/make-sheets/mochi.mjs` (all 36 actions, 16 x 18). Slime and Clad, with the same 36 actions, are drawn by `tools/make-sheets/critters.mjs`. No other character ships; Maple, the default in 1.0.0, is a download in the avatar gallery. Pets saved with an earlier one move to Mochi, Slime or Clad at startup (`RETIRED` in `avatar.rs`). Clad was called Claude until 2026-12-16; renamed because Anthropic's [trademark guidelines](https://www.anthropic.com/legal/trademark-guidelines) need its approval for any use of its names or brand elements. Its look (coral box, four legs) is still close to the Claude Code mascot. Art whose rights are unclear was left out of the public history.
- **Platform:** Windows first.

## Current state

- **Hook test:** done. CLI, VS Code and Antigravity all fire `SessionStart`, `PreToolUse`, `PostToolUse` and `Stop`. Details in `docs/PROTOCOL.md`.
- **Bridge** (`app/src-tauri/src/bridge.rs`): localhost HTTP on 127.0.0.1 with token auth, the four endpoints, state priority, timeouts, size and rate limits. Writes `%APPDATA%\agentpaw\bridge.json` and `token`. Pushes state changes to the UI as the `pet-state` event. Idle sessions sleep after `IDLE_SLEEP_SECS`.
- **Hook relay** (`agentpaw hook --source claude-code`, code in `app/src-tauri/src/hook.rs`): turns a hook's JSON into a PBP event and posts it to the bridge. Exits silently if the pet isn't running. The probe (`tools/hook-probe/`) is also installed in this repo's local `.claude/settings.json`.
- **Pet UI** (`app/src/App.tsx`):
  - Sprite animation for each state, using rows chosen by looking at the faces on the sheet (`app/src/petStates.ts`).
  - Attention cue (`app/src/attention.ts`): hops and a random message from a list of 16 when action is required. Repeats every 60 s until clicked. A click shows the summary and the neutral pose.
  - Idle nudge: one hop after 2 min untouched while idle, always before sleep. Cooldown 10 min.
  - A pet asleep for 3 min fades away (see-through, clicks pass) until its project is active again; tray "Show sleeping pets" brings every faded pet back. See docs/PET-LIFE-PLAN.md.
  - Click on the idle cat: one hop. Rapid clicks (4 in 3 s) get no extra reaction.
  - Calm mode: after 3 errors in 5 min, the error cue stops hopping and repeating; the message stays.
  - Wait cue repeat slows after 10 min. Defaults in `app/src/config.ts`; the Timings tab overrides them.
  - With Windows animation effects off (reduced motion), no hops and no pulsing bubble.
  - Cloud-shaped bubble, and a "zzz" bubble in sleep.
  - First start (no `placements.json` or `settings.json` yet): hatches the starter pet, Mochi, and opens Settings with the first steps. The starter pet (project `*`) shows the most urgent of the projects without their own pet, with the project's name. Released, it only comes back from "Every other project" in the hatch form.
  - Claude Code commands `/hatch [avatar] [name]` and `/release` (`commands.rs`): two files in `.claude/commands`, added and removed with the hooks. A user's own command or skill of the same name is left alone.
  - Other pets are hatched by the user: with `/hatch`, in Settings, Pet tab, "Hatch a pet" (a folder, or a project Claude is working in now), or from a terminal. The installer does not put `agentpaw` on PATH. `agentpaw hatch [avatar] [name]` in a project folder gives that project its pet (one per project); sessions in projects without a pet show on the starter pet, if there is one, and count in the tray tooltip. Example: `agentpaw hatch slime Pip` (flags: `--avatar`, `--name`, `--project`; `agentpaw release [project]` undoes it). The avatar can be an id, a display name or one word of it (`mochi`, `slime`, `clad`, or an imported one); an unknown or ambiguous avatar is refused with the reason. A pet can have its own avatar (also on the Pet tab); without one it follows the Avatar setting. Every pet has a name, "Flora" unless one is given at hatch; the name is the bubble's title and can be changed on the Pet tab. The bubble line is the stage only ("editing App.tsx"). `agentpaw say Hi there!` makes every pet wave and show the message for 6 seconds (`--project <name>` for one pet). "Release this pet" in a pet's menu closes it. The app has no window of its own; it stays in the tray until Quit. Hatched projects are saved in `placements.json`. Up to 8 project pets (Pet tab, 1 to 16). Each pet remembers its position and is moved back on screen after a monitor change.
  - Single instance: a second copy checks the bridge health endpoint and exits if one is running.
  - Tray icon: Hatch a pet, Show sleeping pets, Hide sleeping pets, Settings, Quit. Its tooltip summarises what needs you ("1 waiting for you, 2 working").
  - Settings window (tray or pet menu): Pet (character picker, New character… / Edit… open the Character window, cap, hatched pets with Release, start with Windows, theme), Poses (all 36 actions; only the seven states can be changed), Timings, Sounds (off by default; tones drawn in code, `sounds.ts`), Hooks (install/remove with preview, consent, backup), About.
  - Only the pet's own pixels take the mouse: the app sends the mouse position while it is over a pet's window (`windows::track_cursor`), and the page answers whether that pixel is drawn (`petHit.ts`). Holding the button picks the pet up; letting go lands it.
  - Right-click menu: Settings, Hide this pet, Release this pet, and test actions (dev builds only). Each test sends a real event through the bridge. Show/hide is saved in localStorage.
- **Verified live:** the cat renders on a transparent background. Drag works. The bridge answers health and auth checks. An idle session went to sleep after 15 s. Test events move the cat between states. Hook JSON run through the relay moves a session through think, work, wait and success, and `SessionEnd` removes it.
- **Click:** a click on any busy state (work, think, wait, error, success) shows the summary and the neutral pose. The summary is `project` then the status (for example "desktop-pet" / "running Bash").
- **Checked on the installed build:** `tools/smoke/smoke.mjs` (see the smoke checklist in `docs/PRODUCTION-PLAN.md`).
- **Only a person can check:** how it looks and feels on screen. Dragging, wandering, the egg, the bubble, the right-click menu.

## Config values (production defaults)

- Idle sleep 2 min (`IDLE_SLEEP_SECS` in `app/src-tauri/src/config.rs`), fade away after 3 min asleep (`hideAfterSecs`, 0 never). Nudge after 80 s idle, cooldown 10 min (`app/src/config.ts`). All can be changed in the Timings tab; saved values win.

## Commands

```powershell
cd D:\xwork\projects\desktop-pet\app
npm install
npm run tauri dev          # first Rust build takes several minutes
```

Tests, from the repo root:

```powershell
node --test app/tests/*.test.mjs tools/fit-sheet/*.test.mjs tools/make-sheets/*.test.mjs
cd app ; npm run build
cd src-tauri ; cargo test
```

Smoke checks (a running agentpaw is left alone):

```powershell
node tools/smoke/smoke.mjs "$env:LOCALAPPDATA/agentpaw/agentpaw.exe"
```

Sending a test event by hand (app must be running):

```powershell
echo '{"hook_event_name":"Notification","session_id":"demo"}' | app/src-tauri/target/debug/agentpaw.exe hook --source claude-code
```

Stop the dev app if the port is busy: `Get-NetTCPConnection -LocalPort 1420`.

## Open items

1. **Checks by hand** from the smoke checklist in `PRODUCTION-PLAN.md`, on the installed v1.1.0.
2. **UI redesign: built, check it on Windows.** The Settings tabs, the Character window, the pet's bubble and its right-click menu follow the Stitch designs (not in the public repo).
   - All colours, type and shared controls are in `app/src/theme.css`, with a light and a dark set of tokens. `useTheme.ts` sets `data-theme` on each window.
   - Theme setting (General tab, Appearance): System default (follows Windows: Light or Midnight), Light, or one of six dark themes: Midnight, Navy, Charcoal, Plum, Cocoa, Pine. Midnight is saved as `dark`. Saved in `settings.json` as `theme`; the Settings window previews it before Save, the other windows change on Save.
   - Atkinson Hyperlegible is bundled (`@fontsource/atkinson-hyperlegible`), so no web fonts are loaded.
   - Not built: the window title bars stay native, and the first-start proposal (`11._first_start_proposal`) is only a proposal. The tray menu is native Windows, so it can't be styled.
   - Checked on Windows in the release build, light and dark: every window, the bubble and the menu. The smoke script covers the see-through pet window and the theme change (with a simulated system setting; the real Windows switch is still a check by hand).
3. **Decide:** usage counts (M6) in v1 or later. Decided 2026-12-16: MIT licence; reminders (M5) after v1. The repo goes public, with a cleaned history, and SignPath Foundation signs the releases (`docs/SIGNING.md`; not applied for yet).
4. **Remove or keep the probe hooks** in this repo's `.claude/settings.json`. They are local and not committed.
5. **Token file ACL:** checked 2026-12-16; only the user, SYSTEM and administrators have access.

## Working notes

- Plan before each change, unless the prompt contains `pskip` for that item (`CLAUDE.md`).
- Windows PowerShell 5.1 adds a byte-order mark with `Set-Content -Encoding utf8`, which breaks Tauri's JSON parser. Write files without a BOM.
