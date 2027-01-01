// Right-click menu model. Built from sections so later sections (attention cues, reminders)
// can be added without changing the menu code.

import type { PetState } from "./petStates";

export type MenuItem =
  | { kind: "header"; label: string }
  | { kind: "action"; label: string; action: string }
  | { kind: "toggle"; label: string; checked: boolean; action: string }
  | { kind: "size" }
  | { kind: "separator" };

export const DEV_STATES: readonly PetState[] = [
  "idle",
  "think",
  "work",
  "wait",
  "success",
  "error",
  "sleep",
];

const DEV_LABELS: Record<PetState, string> = {
  idle: "Idle",
  think: "Thinking",
  work: "Working",
  wait: "Action required",
  success: "Task finished",
  error: "Error",
  sleep: "Sleep",
};

export interface MenuOptions {
  devAvailable: boolean; // true in development builds only
  devActionsShown: boolean; // user's show/hide choice
}

/** Returns the menu items. Settings, Size, Hide and Release are always there; test actions only in dev builds. */
export function buildMenu(opts: MenuOptions): MenuItem[] {
  const items: MenuItem[] = [
    { kind: "header", label: "Pet" },
    { kind: "action", label: "Settings…", action: "open-settings" },
    { kind: "size" },
    { kind: "action", label: "Hide this pet", action: "hide-pet" },
    { kind: "action", label: "Release this pet", action: "release-pet" },
  ];

  if (!opts.devAvailable) return items;

  items.push({
    kind: "toggle",
    label: "Show test actions",
    checked: opts.devActionsShown,
    action: "toggle-dev-actions",
  });

  if (opts.devActionsShown) {
    items.push({ kind: "separator" });
    for (const state of DEV_STATES) {
      items.push({ kind: "action", label: DEV_LABELS[state], action: `dev:${state}` });
    }
    items.push({ kind: "action", label: "Clear", action: "dev:clear" });
  }

  return items;
}

/** The bridge state name for a dev action ("dev:work" -> "work"). Null for other actions. */
export function devStateFor(action: string): string | null {
  return action.startsWith("dev:") ? action.slice(4) : null;
}
