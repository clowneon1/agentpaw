# Settings UI (proposal, not built)

Status: proposal. Separate from the hook test. Decide before M1 tray work.

## Where settings live

- **Not on the pet overlay.** The pet window is 256×256 and drag-anywhere. A settings panel there would clutter the cat and fight with dragging.
- **Tray icon menu** (M1 already plans a tray icon):
  - Settings…
  - Pause pet
  - Quit
- **Settings window**, opened from the tray. Small, separate window, closed by default.
  - Connected surfaces: Claude Code CLI, VS Code extension, Antigravity extension, each with status (not installed / installed / last event seen).
  - Install hooks / Remove hooks buttons.
  - Pet: show/hide, size, always on top.

Optional later: right-click on the pet opens the same settings window. Not for v1.

## Install consent flow

1. User clicks Install hooks.
2. The window shows the exact diff to `~/.claude/settings.json` (the hook entries that will be added), plus the backup path.
3. User confirms. The file is backed up first (`settings.json.agentpaw-backup-<timestamp>`).
4. The entries are merged, never overwritten. Existing hooks are left alone.
5. Remove hooks deletes only the entries the pet added, identified by a marker in the command string. If there is no marker, nothing is removed.

## First run

- On first launch the pet shows a one-line bubble: "Open Settings to connect Claude Code." Nothing is installed automatically.

## Open questions

1. Settings window only, or also a first-run wizard shown once?
2. Should "Pause pet" also stop the pet from reacting to hooks (the bridge keeps running, only the animation is paused)?
3. Project-level install (repo `.claude/settings.json`) as an option in the same window, or global only?
