# Working rules for Claude Code

## Rules

1. **Plan first.** Before changing anything, present a short plan and wait for explicit approval. No edits, commits, pushes or PRs before approval. *Exception: if the user's prompt contains `pskip` for an item, skip planning and approval for that item only. The rest of the rules still apply, including tests and no commit without approval.*
2. **Always write tests.** Every change ships with automated tests in the same PR. Run the test command and report the real result before calling work done. Current commands:
   - `cargo test` in `app/src-tauri`
   - `npm run build` in `app` (type-checks and builds the frontend)
   - If `pc-server/tests/run-all-tests.js` exists, register new tests there and run `npm test` in `pc-server`.
3. **Never commit without approval.** Leave finished changes staged (`git add`) for review. Commit, push or open a PR only after explicit approval for that specific change.
4. **Attribution.** A `Co-Authored-By: Claude` trailer on commits is fine. Never add the line "🤖 Generated with Claude Code" (with or without a link) to any commit message, PR title or PR description.

## Working style

- Keep code, docs and replies concise and clean. No unrelated changes.
- Follow the SDLC: plan → approval → branch → implement → test → PR → review → merge.
- Never work directly on `main` or a `release-*` branch. Create a branch first.
  *Exception (current): use only `develop` for all work until the project reaches a sustainable level. Do not create feature branches. Commits go to `develop` after approval.*
- Verify before claiming. Read the code you change, run it, and say plainly what was not verified.
