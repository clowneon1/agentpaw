# Handoff: desktop pet (agentpaw)

Read this first when starting a new session in this folder. It summarizes the work so far.

## Where things are

- Repo: https://github.com/clowneon1/agentpaw (private). Local folder: `D:\xwork\projects\desktop-pet`
- Branch `main`. Commits: `35e056d` (skeleton), `a23b71d` (Tauri scaffold).
- Plan: `docs/PLAN.md` (scope, decision log, milestones, art plan)
- Protocol draft: `docs/PROTOCOL.md` (Pet Bridge Protocol v0.1, draft)
- App: `app/` (Tauri 2 + React + TypeScript, package name `agentpaw`)

## Locked decisions

- **D1:** the pet window is character-sized (256×256), not full screen. The pet moves by moving the window. Clicks on the transparent margin are a known gap; fix later with a Windows region clip.
- **v1 scope:** Claude only. Claude Code CLI, the Claude Code extension in VS Code, and the Claude Code extension in Antigravity IDE. Everything else (chat desktop app, Codex, Cursor, Copilot, Gemini CLI, Antigravity's own hooks) is out of v1.
- **Art:** placeholder only, in `dev-assets/`. Repo sprites are not used (they belong to submitters). The final white Japanese cat comes later.
- **Platform:** Windows first.

## Current state

- Window: transparent, borderless, always on top, no taskbar entry, drag-anywhere. Config in `app/src-tauri/tauri.conf.json`; drag permission in `app/src-tauri/capabilities/default.json`.
- Dev pet: **Code Frenzy Cat** (agentpets.dev) is wired in as the placeholder. `app/src/App.tsx` has a `SpritePet` component that animates the sheet with CSS background-position, scaled 0.75 (144×156 per frame). Sheet and `pet.json` are in `app/public/pets/code-frenzy-cat/`. Source and licence notes are in `dev-assets/code-frenzy-cat/SOURCE.md`. Files are committed to the private repo for now. Licence is not stated on the page, so clear it before any public release.
- Row-to-state mapping is a guess. `pet.json` has no state map. The app plays row 0 (typing on laptop, 6 frames). Check the rest of the 9 rows before adding states.
- Builds: `npm run build` and `cargo check` pass. `npm run tauri dev` runs. Screenshot confirmed the cat is visible on a transparent background. Drag was not tested.
- Uncommitted: the window changes, the sprite renderer, the dev assets, the decision log in `docs/PLAN.md`, and this file.

## Commands

```powershell
cd D:\xwork\projects\desktop-pet\app
npm install
npm run tauri dev
```

The first Rust build takes several minutes.

## Open items

1. Confirm drag works on the window (cat visible and margins transparent are confirmed).
2. Commit and push the current changes. Commit the dev assets too (private repo, user approved).
3. Hook test: confirm the Claude Code CLI, VS Code extension, and Antigravity extension all fire Claude Code hooks (the test in PLAN.md). Nothing has been tested yet.
4. Map the Code Frenzy Cat sheet's 9 rows to states (idle, walk, wave, sad, and so on). Decide later whether it stays as the dev pet or the final art route is chosen (hand-drawn, generate-and-fix, or commission).
5. Start the bridge: a localhost server with token auth, per PROTOCOL.md, in the Rust side of `app/`.
6. Write the Claude Code adapter in `adapters/claude-code/`, with consent and backup before editing `~/.claude/settings.json`.

## Notes for the next session

- Use Bun or npm as above. The repo for AgentPets (`agentpets-dev`) is a separate clone at `D:\xwork\projects\agentpets-dev` and is only a reference, not part of this project.
- The dev app may still be running from the earlier launch. Stop it before starting a new one (`Get-NetTCPConnection -LocalPort 1420` to find it).
- Windows PowerShell 5.1 adds a byte-order mark with `Set-Content -Encoding utf8`, which breaks Tauri's JSON parser. Write files without a BOM.
