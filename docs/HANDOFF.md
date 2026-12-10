# Handoff: desktop pet (agentpaw)

Read this first when starting a new session in this folder.

## Where things are

- Repo: https://github.com/clowneon1/agentpaw (private). Local folder: `D:\xwork\projects\desktop-pet`
- **Working branch: `develop`.** Use only this branch until the project is stable. No feature branches for now (see `CLAUDE.md`).
- `main` has PR #1 merged (bridge server, dev pet, hook test results). `develop` is ahead of it.
- Plan: `docs/PLAN.md` (scope, decision log, milestones)
- Protocol: `docs/PROTOCOL.md` (Pet Bridge Protocol v0.1, with hook test results)
- Attention and wellbeing design: `docs/ATTENTION.md` (design only, not built)
- Settings design: `docs/SETTINGS-UI.md` (proposal, not built)
- Working rules: `CLAUDE.md`

## Locked decisions

- **D1:** the pet window is 256×256. It grows to the right only while the right-click menu is open.
- **v1 scope:** Claude Code only, in the CLI, VS Code and Antigravity. The hook test passed for all three. Everything else is out of v1.
- **Approvals:** the native Claude Code prompt stays. The pet shows a summary bubble and an action-required alert. No yes/no from the pet for now.
- **Art:** the default pet is Puppy (`app/public/pets/puppy/`, Pages A and B, 16 x 18), fitted with `tools/fit-sheet` from `dev-assets/new 9x16 puppy.png` and `dev-assets/Bnew puppy.png`. Fluffy Dog (`app/public/pets/fluffy-dog/`, 8 x 9) stays as a built-in. The Code Frenzy Cat from agentpets.dev is no longer shipped; it stays in `dev-assets/code-frenzy-cat/` only as the layout reference.
- **Platform:** Windows first.

## Current state

- **Hook test:** done. CLI, VS Code and Antigravity all fire `SessionStart`, `PreToolUse`, `PostToolUse` and `Stop`. Details in `docs/PROTOCOL.md`.
- **Bridge** (`app/src-tauri/src/bridge.rs`): localhost HTTP on 127.0.0.1 with token auth, the four endpoints, state priority, timeouts, size and rate limits. Writes `%APPDATA%\agentpaw\bridge.json` and `token`. Pushes state changes to the UI as the `pet-state` event. Idle sessions sleep after `IDLE_SLEEP_SECS`.
- **Hook relay** (`agentpaw hook --source claude-code`, code in `app/src-tauri/src/hook.rs`): turns a hook's JSON into a PBP event and posts it to the bridge. Exits silently if the pet isn't running. The probe (`tools/hook-probe/`) is also installed in this repo's local `.claude/settings.json`.
- **Pet UI** (`app/src/App.tsx`):
  - Sprite animation for each state, using rows chosen by looking at the faces on the sheet (`app/src/petStates.ts`).
  - Attention cue (`app/src/attention.ts`): hops and a random message from a list of 16 when action is required. Repeats every 60 s until clicked. A click shows the summary and the neutral pose.
  - Idle nudge: one hop after 2 min untouched while idle, always before sleep. Cooldown 10 min.
  - A pet asleep for 5 min fades away (see-through, clicks pass) until its project is active again; tray "Show sleeping pets" brings every faded pet back. See docs/PET-LIFE-PLAN.md.
  - Click on the idle cat: one hop. Rapid clicks (4 in 3 s) get no extra reaction.
  - Calm mode: after 3 errors in 5 min, the error cue stops hopping and repeating; the message stays.
  - Wait cue repeat slows after 10 min. Defaults in `app/src/config.ts`; the Timings tab overrides them.
  - With Windows animation effects off (reduced motion), no hops and no pulsing bubble.
  - Cloud-shaped bubble, and a "zzz" bubble in sleep.
  - No pet shows until one is hatched. `agentpaw hatch [avatar] [name]` in a project folder gives that project its pet (one per project); sessions in projects without a pet are only counted in the tray tooltip. Example: for example `agentpaw hatch penguin Pip` (flags: `--avatar`, `--name`, `--project`; `agentpaw release [project]` undoes it). The avatar can be an id, a display name or one word of it (`cat`, `slime`, `ghost`, `bot`, `penguin`, or an imported one); an unknown or ambiguous avatar is refused with the reason. A pet can have its own avatar (also on the Pet tab); without one it follows the Avatar setting. Every pet has a name, "Flora" unless one is given at hatch; the name is the bubble's title and can be changed on the Pet tab. The bubble line is the stage only ("editing App.tsx"). `agentpaw say Hi there!` makes every pet wave and show the message for 6 seconds (`--project <name>` for one pet). "Release this pet" in a pet's menu closes it. The app has no window of its own; it stays in the tray until Quit. Hatched projects are saved in `placements.json`. Up to 8 project pets (Pet tab, 1 to 16). Each pet remembers its position and is moved back on screen after a monitor change.
  - Single instance: a second copy checks the bridge health endpoint and exits if one is running.
  - Tray icon: Settings, Quit. Its tooltip summarises what needs you ("1 waiting for you, 2 working").
  - Settings window (tray or pet menu): Pet (character picker, New character… / Edit… open the Character window, cap, hatched pets with Release, start with Windows), Poses, Timings, Hooks (install/remove with preview, consent, backup), About.
  - Right-click menu: Settings, Release this pet, and test actions (dev builds only). Each test sends a real event through the bridge. Show/hide is saved in localStorage.
- **Verified live:** the cat renders on a transparent background. Drag works. The bridge answers health and auth checks. An idle session went to sleep after 15 s. Test events move the cat between states. Hook JSON run through the relay moves a session through think, work, wait and success, and `SessionEnd` removes it.
- **Click:** a click on any busy state (work, think, wait, error, success) shows the summary and the neutral pose. The summary is `project` then the status (for example "desktop-pet" / "running Bash").
- **Not verified on screen:** the menu's window resize, the cloud bubble, the nudge hop, the 2-minute sleep, the click calm-down and summary, the new click hop, calm mode and slower repeat, and how the wrapped bubble looks.

## Config values (production defaults)

- Idle sleep 3 min (`IDLE_SLEEP_SECS` in `app/src-tauri/src/config.rs`), fade away after 5 min asleep (`hideAfterSecs`, 0 never). Nudge after 2 min idle, cooldown 10 min (`app/src/config.ts`). All can be changed in the Timings tab; saved values win.

## Commands

```powershell
cd D:\xwork\projects\desktop-pet\app
npm install
npm run tauri dev          # first Rust build takes several minutes
```

Tests:

```powershell
cd D:\xwork\projects\desktop-pet
node --test app/tests/attention.test.mjs app/tests/petStates.test.mjs app/tests/menu.test.mjs
cd app\src-tauri ; cargo test
cd ..\.. ; cd app ; npm run build
```

Sending a test event by hand (app must be running):

```powershell
echo '{"hook_event_name":"Notification","session_id":"demo"}' | app/src-tauri/target/debug/agentpaw.exe hook --source claude-code
```

Stop the dev app if the port is busy: `Get-NetTCPConnection -LocalPort 1420`.

## Open items

1. **Check on screen:** the right-click menu resize (the window is non-resizable, so this may need a different approach), the cloud bubble, the idle nudge, and the 2-minute sleep.
2. **Commit and push** `develop` after each tested change. See `git log` for the latest push.
3. **Remove or keep the probe hooks** in this repo's `.claude/settings.json`. They are local and not committed.
4. **Install the hooks globally** into `~/.claude/settings.json` from Settings, Hooks tab (preview, consent, backup). Only this project's `.claude/settings.json` has them so far.
5. **Reminders** (stand-up, water, touch grass): design in `docs/ATTENTION.md`. Intervals stay configurable. Decide defaults later.
6. **Summary counts** from the bridge (for example "3 tools ran"). Needs the bridge to count tool events per session. Fixed labels for now.
7. **Sprite row mapping:** confirm the expression choices on a larger view, and decide whether this sheet stays as the dev pet.
8. **Token file ACL:** `icacls` restriction is not verified.
9. **UI tests:** only pure logic is tested in Node. The React UI and the full chain (hook relay → bridge → UI) have no automated test. A browser-driver setup would need approval.

## Working notes

- Plan before each change, unless the prompt contains `pskip` for that item (`CLAUDE.md`).
- Never commit without approval. Leave finished work staged.
- Windows PowerShell 5.1 adds a byte-order mark with `Set-Content -Encoding utf8`, which breaks Tauri's JSON parser. Write files without a BOM.
