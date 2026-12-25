// The window themes: light, six dark ones, or whichever the system asks for. The choice is saved with the other settings; these are the rules,
// kept apart from the screen so they can be tested. useTheme.ts applies them to a window.

export type Theme = "light" | "dark" | "navy" | "charcoal" | "plum" | "cocoa" | "pine";
export type ThemePref = "system" | Theme;

/** The choices in the order the dropdown shows them. Midnight is saved as "dark", as before there
 * were several dark themes. Keep in step with THEMES in settings.rs and the blocks in theme.css. */
export const THEME_OPTIONS: readonly [ThemePref, string][] = [
  ["system", "System default"],
  ["light", "Light"],
  ["dark", "Midnight"],
  ["navy", "Navy"],
  ["charcoal", "Charcoal"],
  ["plum", "Plum"],
  ["cocoa", "Cocoa"],
  ["pine", "Pine"],
];

/** A saved or cached value as a theme choice. Anything unknown follows the system. */
export function themePref(value: unknown): ThemePref {
  return THEME_OPTIONS.find(([id]) => id === value)?.[0] ?? "system";
}

/** The theme to draw: the choice, or light or Midnight when the choice is "system". */
export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}
