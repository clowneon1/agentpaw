# Tools

| Tool | What it does |
| --- | --- |
| `make-sheets/maple.mjs` | Draws Maple, a red panda for the avatar gallery (`maple.mjs out.png`), and has the sheet drawing the others share. Poses are in `maple-poses.mjs`. Needs Edge or Chrome |
| `logo/logo.mjs` | Makes every app, tray and website icon from the logo |
| `make-sheets/critters.mjs` | Draws Slime and Clad (`critters.mjs slime`). Poses are in `critter-poses.mjs` |
| `make-sheets/mochi.mjs` | Draws Mochi, the default character. It uses the critters' poses, with the tail and face in place of arms |
| `make-sheets/gallery.mjs` | Draws the ten avatars of the gallery's second batch (`gallery.mjs quackers out.png`): Quackers, Yuzu, Lotl, Wisp, Ember, Glitch, Tapi, Spike, Zero and Hana. They use the critters' poses; `gallery-kit.mjs` has the shared faces and props |
| `make-sheets/soft.mjs` | Draws the ten avatars of the gallery's third batch (`soft.mjs bada out.png`): Bada, Puddle, Quilt, Pippin, Berry, Blub, Nimbus, Biscuit (id `socks`), Genda and Pocket. `soft/` has the line, the characters and their actions |
| `make-sheets/scenes.mjs`, `props.mjs` | What each of those twenty adds to an action (desk, thoughts, small parts of its own), and the props they share. No hands, seen from the front, no hearts on a pat: the app draws that one |
| `website/sprites.py` | Cuts the website's small character sheets from the full ones (needs Python with Pillow and the agentpaw-avatars folder) |
| `website/large.mjs` | Redraws the characters the website shows big, sharper (needs Python with Pillow) |
| `release/repack.mjs` | Packs a signed app into the installer again (used by the release workflow) |
| `make-sheets/references.mjs` | Draws the bundled characters side by side, into `dev-assets/character-refs` |
| `fit-sheet/fit-sheet.mjs` | Fits generated pictures of poses into an exact character sheet |
| `smoke/smoke.mjs` | Runs the release smoke checks against an installed build, in its own data folder |
| `hook-probe/` | Logs which Claude Code hooks fire |
