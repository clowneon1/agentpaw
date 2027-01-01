<img src="website/assets/icon.png" alt="" width="96">

# agentpaw

A desktop pet for Windows that shows what Claude Code is doing. Each project gets its own pet: it
thinks, types, waits for you, celebrates and naps along with that project's sessions.

<p>
  <img src="dev-assets/character-refs/mochi.png" alt="Mochi, a chubby orange and white cat" height="150">
  <img src="dev-assets/character-refs/slime.png" alt="Slime, a round blue blob" height="150">
  <img src="dev-assets/character-refs/clad.png" alt="Clad, a boxy coral critter" height="150">
</p>

It works with the Claude Code CLI and the extension in VS Code and Antigravity. Mochi, Slime and
Clad are built in. Get more characters in the app, or make your own.

## Install

Needs Windows 10 or 11, and Claude Code.

1. [Download the installer](https://github.com/clowneon1/agentpaw/releases/latest/download/agentpaw-setup.exe)
   and run it. It is not code signed yet, so Windows may warn you: choose **More info**, then
   **Run anyway**. Mochi hatches on your desktop and Settings opens with the first steps. After
   that, agentpaw lives in the tray: click its icon for Settings, or right-click it for the menu.
2. On the **Hooks** tab, install the Claude Code hooks. You see what changes first, and a backup of
   the file is kept. Sessions that are already running may need a restart to pick them up.
3. Mochi now shows what Claude is doing in any project. To give a project its own pet, type
   `/hatch` in Claude Code there, or use **Hatch a pet** on the **Pet** tab.

| In Claude Code | What it does |
| --- | --- |
| `/hatch` | Hatches a pet for the folder you are in. If it has one, the pet waves |
| `/hatch slime Rusty` | The same, with a character and a name. Changes them if there is a pet |
| `/release` | Closes that folder's pet. Hatched again, it keeps its name and character |

There is one pet per folder. Folders are told apart by name only, so two folders called `api` share
a pet.

Click the pet to pet it, hold it to pick it up and drag it anywhere, right-click it for its menu,
which also has a slider for its size.

When agentpaw starts, your pets stay out of sight. Each one appears when Claude Code starts working in its
project, or all of them when you choose **Show sleeping pets** in the tray.

In the way? **Hide this pet** in its menu sends it off. It comes back while Claude needs you, or when you
choose **Show sleeping pets** or type `/hatch`. **Hide sleeping pets** in the tray clears away the sleepers.

Sounds are off until you turn them on in **Settings › Sounds**.

**Uninstall:** first remove the hooks (**Hooks** tab, **Remove the pet's hooks instead**), then
uninstall agentpaw in Windows Settings, Apps.

## Privacy

Everything stays on your computer. The app listens on 127.0.0.1 only, behind a token. It goes online
only for these two things, and sends nothing about you or your work:

- **Get more avatars…** reads the list, previews and the avatars you download from
  [agentpaw-avatars](https://github.com/clowneon1/agentpaw-avatars) on GitHub.
- **Settings** asks GitHub for the newest version when it opens. A dot on **About** means there is one.
  A dot on **Hooks** means an update brought a new hook: install the hooks once more.
  It is downloaded and installed only if you choose **Update now**.

It receives event names, tool names, project folder names, and the name
(not the path) of a file or the host of a web page being read. If you turn on **Settings › General ›
Show what commands are for** (off by default), also Claude's short description of each shell command.
Never the command itself, prompts, code or output.

## Layout

| Folder | What is in it |
| --- | --- |
| `app/` | The app: Rust bridge and windows (`src-tauri/`), React UI (`src/`), characters (`public/pets/`) |
| `docs/` | Plans and design. Start with [HANDOFF.md](docs/HANDOFF.md) |
| `tools/` | Character drawing and fitting, smoke checks ([README](tools/README.md)) |
| `website/` | The public page. Deployed by hand: **Actions › Deploy GitHub Pages › Run workflow** |
| `dev-assets/` | Pictures of the characters. Not shipped |

## Develop

Needs Node.js 22+, stable Rust with the MSVC toolchain, and WebView2 (part of Windows 11).

```powershell
cd app
npm install
npm run tauri dev                        # run it
npm run tauri build -- --bundles nsis    # build the installer
```

Tests, from the repo root:

```powershell
node --test app/tests/*.test.mjs tools/*/*.test.mjs
cd app/src-tauri; cargo test
```

## Contribute

Fixes and ideas are welcome. **To add a character, go to
[agentpaw-avatars](https://github.com/clowneon1/agentpaw-avatars#send-it-in)**; this repo is the app itself.
For anything big, [open an issue](https://github.com/clowneon1/agentpaw/issues) first so we can agree on it.

1. Press **Fork** at the top of this page. Then get your copy and start a branch from `develop`, where
   new work goes (`main` holds the released version):

   ```powershell
   git clone https://github.com/<your-user>/agentpaw
   cd agentpaw
   git remote add upstream https://github.com/clowneon1/agentpaw
   git fetch upstream
   git switch --no-track -c my-change upstream/develop
   ```

2. Make the change and add a test for it. Keep to one topic, and run the tests and `npm run build` as in
   [Develop](#develop).
3. Commit and push:

   ```powershell
   git add -A
   git commit -m "Say what changed"
   git push -u origin my-change
   ```

4. Open your fork on GitHub, press **Compare & pull request** and **set the base branch to `develop`**. Say
   what changed, why, and what you tested. Add a picture if it can be seen.

## Code signing policy

Releases are not signed yet. Once the project is accepted by SignPath: free code signing provided by
[SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers, reviewers and approvers: [clowneon1](https://github.com/clowneon1)
- Privacy: this program will not transfer any information to other networked systems unless
  specifically requested by the user or the person installing or operating it.

## License

[MIT](LICENSE). Claude and Claude Code are trademarks of Anthropic. agentpaw is an independent project, not
made or endorsed by Anthropic.

Made with love by [clowneon1](https://github.com/clowneon1).
