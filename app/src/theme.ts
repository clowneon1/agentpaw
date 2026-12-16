// Light, dark or system theme. The choice is saved with the other settings; these are the rules,
// kept apart from the screen so they can be tested. useTheme.ts applies them to a window.

export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

/** The choices in the order the dropdown shows them. */
export const THEME_OPTIONS: readonly [ThemePref, string][] = [
  ["system", "System default"],
  ["light", "Light"],
  ["dark", "Dark"],
];

/** A saved or cached value as a theme choice. Anything unknown follows the system. */
export function themePref(value: unknown): ThemePref {
  return value === "light" || value === "dark" ? value : "system";
}

/** The theme to draw: the choice, or the system's when the choice is "system". */
export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}
