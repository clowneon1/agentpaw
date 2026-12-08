# Working rules for Claude Code

## Rules

1. **Plan first, approval not required on `develop`.** Show a short plan before a change. Until v1, do not wait for approval: go ahead, on `develop` only. *Exception: `pskip` in a prompt still skips planning for that item.*
2. **Always write tests.** Every change ships with automated tests in the same PR. Run the test command and report the real result before calling work done. Current commands:
   - `cargo test` in `app/src-tauri`
   - `npm run build` in `app` (type-checks and builds the frontend)
   - If `pc-server/tests/run-all-tests.js` exists, register new tests there and run `npm test` in `pc-server`.
3. **Commit and push to `develop` without approval until v1.** Commit finished, tested changes directly to `develop`, and push `develop` to `origin`. Do not open or merge PRs, and do not touch `main` or `release-*`, without explicit approval.
4. **Attribution.** A `Co-Authored-By: Claude` trailer on commits is fine. Never add the line "🤖 Generated with Claude Code" (with or without a link) to any commit message, PR title or PR description.

## Working style

- Keep code, docs and replies concise and clean. No unrelated changes.
- Until v1, work only on `develop`. Do not create feature branches. Never work on `main` or a `release-*` branch.
- After v1, go back to the full SDLC: plan → approval → branch → implement → test → PR → review → merge.
- Verify before claiming. Read the code you change, run it, and say plainly what was not verified.
