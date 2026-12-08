import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { SettingsWindow } from "./Settings";

// The app starts the settings window with __PET_VIEW__ set to "settings"; every other window is the pet.
const isSettings = (window as unknown as { __PET_VIEW__?: string }).__PET_VIEW__ === "settings";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isSettings ? <SettingsWindow /> : <App />}
  </React.StrictMode>,
);
