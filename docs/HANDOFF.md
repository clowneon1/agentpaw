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
- **Art:** the placeholder is the Code Frenzy Cat from agentpets.dev, in `dev-assets/code-frenzy-cat/`. Licence is not stated, so clear it before any public release.
- **Platform:** Windows first.

## Current state

- **Hook test:** done. CLI, VS Code and Antigravity all fire `SessionStart`, `PreToolUse`, `PostToolUse` and `Stop`. Details in `docs/PROTOCOL.md`.
- **Bridge** (`app/src-tauri/src/bridge.rs`): localhost HTTP on 127.0.0.1 with token auth, the four endpoints, state priority, timeouts, size and rate limits. Writes `%APPDATA%\agentpaw\bridge.json` and `token`. Pushes state changes to the UI as the `pet-state` event. Idle sessions sleep after `IDLE_SLEEP_SECS`.
- **Helper** (`adapters/claude-code/petbridge.js`): turns a hook's JSON into a PBP event and posts it to the bridge. Exits silently if the pet isn't running. Not yet installed as a hook. The probe (`tools/hook-probe/`) is still installed only in this repo's local `.claude/settings.json`.
- **Pet UI** (`app/src/App.tsx`):
  - Sprite animation for each state, using rows chosen by looking at the faces on the sheet (`app/src/petStates.ts`).
  - Attention cue (`app/src/attention.ts`): hops and a random message from a list of 16 when action is required. Repeats every 60 s until clicked. A click shows the summary and the neutral pose.
  - Idle nudge: one hop after 60 s untouched while idle. Cooldown 5 min.
  - Click on the idle cat: one hop. Rapid clicks (4 in 3 s) get no extra reaction.
  - Calm mode: after 3 errors in 5 min, the error cue stops hopping and repeating; the message stays.
  - Wait cue repeat slows after 10 min. All of these are set in `app/src/config.ts`.
  - Cloud-shaped bubble, and a "zzz" bubble in sleep.
  - One pet window per project: sessions are grouped by the project folder name. Sessions with no project use the main window. Windows open once per project per run, up to 8 (`MAX_PET_WINDOWS` in `app/src-tauri/src/config.rs`). Closing a project window is not built yet, so it stays until the app quits.
  - Single instance: a second copy checks the bridge health endpoint and exits if one is running.
  - Right-click menu with test actions (dev builds only). Each test sends a real event through the bridge. Show/hide is saved in localStorage.
- **Verified live:** the cat renders on a transparent background. Drag works. The bridge answers health and auth checks. An idle session went to sleep after 15 s. Test events move the cat between states. Hook JSON run through `petbridge.js` moves a session through think, work, wait and success, and `SessionEnd` removes it.
- **Click:** a click on any busy state (work, think, wait, error, success) shows the summary and the neutral pose. The summary is `project` then the status (for example "desktop-pet" / "running Bash").
- **Not verified on screen:** the menu's window resize, the cloud bubble, the nudge hop, the 2-minute sleep, the click calm-down and summary, the new click hop, calm mode and slower repeat, and how the wrapped bubble looks.

## Config values (test values active)

- `app/src-tauri/src/config.rs`: `IDLE_SLEEP_SECS = 120`. Production is 600.
- `app/src/config.ts`: nudge after 60 s idle, cooldown 300 s. Production is 15 min idle and 30 min cooldown.

## Commands

```powershell
cd D:\xwork\projects\desktop-pet\app
npm install
npm run tauri dev          # first Rust build takes several minutes
```

Tests:

```powershell
cd D:\xwork\projects\desktop-pet
node --test app/tests/attention.test.mjs app/tests/petStates.test.mjs app/tests/menu.test.mjs adapters/claude-code/petbridge.test.js
cd app\src-tauri ; cargo test
cd ..\.. ; cd app ; npm run build
```

Sending a test event by hand (app must be running):

```powershell
echo '{"hook_event_name":"Notification","session_id":"demo"}' | node adapters/claude-code/petbridge.js emit --source claude-code
```

Stop the dev app if the port is busy: `Get-NetTCPConnection -LocalPort 1420`.

## Open items

1. **Check on screen:** the right-click menu resize (the window is non-resizable, so this may need a different approach), the cloud bubble, the idle nudge, and the 2-minute sleep.
2. **Commit and push** `develop` after each tested change. Latest push: `2b8bf3d`.
3. **Remove or keep the probe hooks** in this repo's `.claude/settings.json`. They are local and not committed.
4. **Install the petbridge hooks globally** into `~/.claude/settings.json`. Only this project's `.claude/settings.json` has them (installed). Run `node adapters/claude-code/install-hooks.js` for a dry run, then add `--apply` after consent (it backs the file up first). `--remove --apply` undoes it. The Settings window (`docs/SETTINGS-UI.md`) will do the same later.
5. **Reminders** (stand-up, water, touch grass): design in `docs/ATTENTION.md`. Intervals stay configurable. Decide defaults later.
6. **Summary counts** from the bridge (for example "3 tools ran"). Needs the bridge to count tool events per session. Fixed labels for now.
7. **Sprite row mapping:** confirm the expression choices on a larger view, and decide whether this sheet stays as the dev pet.
8. **Token file ACL:** `icacls` restriction is not verified.
9. **UI tests:** only pure logic is tested in Node. The React UI and the full chain (hook → petbridge → bridge → UI) have no automated test. A browser-driver setup would need approval.

## Working notes

- Plan before each change, unless the prompt contains `pskip` for that item (`CLAUDE.md`).
- Never commit without approval. Leave finished work staged.
- Windows PowerShell 5.1 adds a byte-order mark with `Set-Content -Encoding utf8`, which breaks Tauri's JSON parser. Write files without a BOM.
