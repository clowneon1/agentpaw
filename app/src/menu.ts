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
  inProject?: boolean; // true for a hatched project's pet, which can be released
  hatchable?: readonly string[]; // main pet only: active projects that could get their own pet
}

/** At most this many "Hatch a pet for …" entries, so the menu fits its window. */
export const MAX_HATCH_ITEMS = 4;
const HATCH_PREFIX = "hatch:";

/** Returns the menu items. Settings is always there; test actions only in dev builds. */
export function buildMenu(opts: MenuOptions): MenuItem[] {
  const items: MenuItem[] = [
    { kind: "header", label: "Pet" },
    { kind: "action", label: "Settings…", action: "open-settings" },
  ];
  if (opts.inProject) {
    items.push({ kind: "action", label: "Release this pet", action: "release-pet" });
  } else {
    for (const project of (opts.hatchable ?? []).slice(0, MAX_HATCH_ITEMS)) {
      items.push({ kind: "action", label: `Hatch a pet for ${project}`, action: HATCH_PREFIX + project });
    }
  }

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

/** The project a hatch action names ("hatch:api" -> "api"). Null for other actions. */
export function hatchProjectFor(action: string): string | null {
  return action.startsWith(HATCH_PREFIX) ? action.slice(HATCH_PREFIX.length) : null;
}

/** The bridge state name for a dev action ("dev:work" -> "work"). Null for other actions. */
export function devStateFor(action: string): string | null {
  return action.startsWith("dev:") ? action.slice(4) : null;
}
