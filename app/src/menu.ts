// Right-click menu model. Built from sections so later sections (attention cues, reminders)
// can be added without changing the menu code.

import type { PetState } from "./petStates";

export type MenuItem =
  | { kind: "header"; label: string }
  | { kind: "action"; label: string; action: string }
  | { kind: "toggle"; label: string; checked: boolean; action: string }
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

/** Returns the menu items, or an empty list when there is nothing to show. */
export function buildMenu(opts: MenuOptions): MenuItem[] {
  if (!opts.devAvailable) return [];

  const items: MenuItem[] = [
    { kind: "header", label: "Pet" },
    {
      kind: "toggle",
      label: "Show test actions",
      checked: opts.devActionsShown,
      action: "toggle-dev-actions",
    },
  ];

  if (opts.devActionsShown) {
    items.push({ kind: "separator" });
    for (const state of DEV_STATES) {
      items.push({ kind: "action", label: DEV_LABELS[state], action: `dev:${state}` });
    }
    items.push({ kind: "action", label: "Clear", action: "dev:clear" });
  }

  return items;
}

/** Action ids that send a state to the bridge. Returns the state name, or null. */
export function devStateFor(action: string): string | null {
  return action.startsWith("dev:") ? action.slice(4) : null;
}
