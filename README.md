# agentpaw

A desktop pet for Windows that shows what Claude Code is doing. Each project gets its own pet: it
thinks, types, waits for you, celebrates and naps along with that project's sessions. It works with
the Claude Code CLI and the extension in VS Code and Antigravity.

Status: **version 0.1.0, in final testing.** Not released yet.

## Use it

1. Run the installer, `agentpaw_0.1.0_x64-setup.exe`. It is not code signed, so Windows may warn
   you. agentpaw starts in the tray; no window opens.
2. Right-click the tray icon and choose **Settings…**. On the **Hooks** tab, install the Claude
   Code hooks. You see what changes first, and a backup of the file is kept.
3. On the **Pet** tab, under **Hatch a pet**, choose a project folder and press **Hatch**. Sessions
   that are already running may need a restart to pick up the hooks.

Click the pet to pet it, drag it anywhere, right-click it for its menu. Maple the red panda is the
default; the Pet tab also has Slime and Clad, and you can make your own.

## Privacy

Everything stays on your computer. The app listens on 127.0.0.1 only, behind a token, and makes no
network calls. It receives event names, tool names, project folder names, and the name (not the
path) of a file or the host of a web page being read. Never prompts, code or output.

## Layout

| Folder | What is in it |
| --- | --- |
| `app/` | The app: Rust bridge and windows (`src-tauri/`), React UI (`src/`), characters (`public/pets/`) |
| `docs/` | Plans and design. Start with [HANDOFF.md](docs/HANDOFF.md) |
| `tools/` | Character drawing and fitting, smoke checks ([README](tools/README.md)) |
| `dev-assets/` | Source art. Not shipped |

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
node --test app/tests/*.test.mjs tools/fit-sheet/*.test.mjs tools/make-sheets/*.test.mjs
cd app/src-tauri; cargo test
```

## Code signing policy

Releases are not signed yet. Once the project is accepted: free code signing provided by
[SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers, reviewers and approvers: [clowneon1](https://github.com/clowneon1)
- Privacy: this program will not transfer any information to other networked systems unless
  specifically requested by the user or the person installing or operating it.

## License

[MIT](LICENSE)
