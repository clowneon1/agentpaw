# App

Tauri 2 app for the pet overlay: a Rust bridge server plus a React UI for the sprite.

Scaffolded with Tauri 2 + React + TypeScript (Vite).

## Run

```powershell
cd app
npm install
npm run tauri dev
```

## Layout

- `src/`: React UI (pet, bubble, menu, Settings and Character windows)
- `src-tauri/`: Rust side (windows, tray, bridge server, hook command, settings)
- `public/pets/`: the characters that ship
- `tests/`: Node tests for the UI rules

How it fits together: [docs/HANDOFF.md](../docs/HANDOFF.md).
