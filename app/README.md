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

- `src/` React UI (sprite renderer, later the overlay controls)
- `src-tauri/` Rust backend (window setup, bridge server, state machine, later)
- `public/` static files served by Vite

## Next steps

- Make the window transparent, borderless, always-on-top, and click-through except over the pet
- Render the sprite sheet from `dev-assets/`
- Add the localhost bridge from `docs/PROTOCOL.md`
