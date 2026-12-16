// Applies the theme to this window: the saved choice (or a preview of an unsaved one), and the
// system's light or dark setting when the choice is "system". Every window calls it.

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { resolveTheme, themePref, type Theme, type ThemePref } from "./theme";

const CACHE_KEY = "agentpaw.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;
}

/** Sets the theme on the page root, where theme.css reads it. Not color-scheme on the root: the
 * pet window must stay see-through, so only the .ui windows set it (theme.css). */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/** Applies the last known theme before the first paint, so a window doesn't flash light. */
export function applyCachedTheme() {
  applyTheme(resolveTheme(themePref(localStorage.getItem(CACHE_KEY)), systemDark()));
}

/** Keeps this window's theme in step. `preview` (the Settings draft) wins over the saved choice. */
export function useTheme(preview?: ThemePref) {
  const [saved, setSaved] = useState<ThemePref>(() => themePref(localStorage.getItem(CACHE_KEY)));
  const [dark, setDark] = useState(systemDark);

  useEffect(() => {
    const take = (s: { theme?: unknown }) => {
      const pref = themePref(s.theme);
      localStorage.setItem(CACHE_KEY, pref);
      setSaved(pref);
    };
    invoke<{ theme?: unknown }>("get_settings").then(take).catch(() => {});
    const unlisten = listen<{ theme?: unknown }>("settings-changed", (e) => take(e.payload));
    const query = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
    const onChange = () => setDark(systemDark());
    query?.addEventListener("change", onChange);
    return () => {
      unlisten.then((stop) => stop());
      query?.removeEventListener("change", onChange);
    };
  }, []);

  const theme = resolveTheme(preview ?? saved, dark);
  useEffect(() => applyTheme(theme), [theme]);
  return theme;
}
