import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { SettingsWindow } from "./Settings";
import { CharacterWindow } from "./CharacterWindow";

// The app starts the settings and character windows with __PET_VIEW__ set; every other window is the pet.
const view = (window as unknown as { __PET_VIEW__?: string }).__PET_VIEW__;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {view === "settings" ? <SettingsWindow /> : view === "character" ? <CharacterWindow /> : <App />}
  </React.StrictMode>,
);
