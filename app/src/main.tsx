import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./theme.css";
import App from "./App";
import { SettingsWindow } from "./Settings";
import { CharacterWindow } from "./CharacterWindow";
import { applyCachedTheme } from "./useTheme";

// The app starts the settings and character windows with __PET_VIEW__ set; every other window is the pet.
const view = (window as unknown as { __PET_VIEW__?: string }).__PET_VIEW__;

// The last known theme, before the first paint; each window then follows the saved choice.
applyCachedTheme();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {view === "settings" ? <SettingsWindow /> : view === "character" ? <CharacterWindow /> : <App />}
  </React.StrictMode>,
);
