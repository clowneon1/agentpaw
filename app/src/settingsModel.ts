// The settings window's data and rules, kept apart from the screen so they can be tested.
// Limits and defaults mirror app/src-tauri/src/settings.rs. The bridge checks them again on save.

import type { UiTimings } from "./config.ts";
import type { SoundSettings } from "./sounds.ts";
import type { ThemePref } from "./theme.ts";
import { ANIMS, STATES, type Anim, type PetState } from "./petStates.ts";
import { MAX_COLS, MAX_ROWS } from "./sheet.ts";

export type Tab = "pet" | "poses" | "timings" | "sounds" | "hooks" | "general" | "about";

/** The tabs in the order shown. */
export const TABS: [Tab, string][] = [
  ["pet", "Pet"],
  ["poses", "Poses"],
  ["timings", "Timings"],
  ["sounds", "Sounds"],
  ["hooks", "Hooks"],
  ["general", "General"],
  ["about", "About"],
];

export interface TimingsSettings {
  idleSleepSecs: number;
  shortStateSecs: number;
  silentWorkSecs: number;
  hideAfterSecs: number; // a sleeping pet fades away after this long; 0 never
}

export interface SettingsFull {
  timings: TimingsSettings;
  ui: UiTimings;
  avatar: string; // "bundled" or an imported avatar id
  poses: Partial<Record<PetState, Anim>>; // saved poses only; missing states use the defaults
  maxPetWindows: number; // most project pet windows open at once
  theme: ThemePref; // window colours: follow the system, or always light or dark
  sound: SoundSettings;
  showCommandDescriptions: boolean; // the bubble says what a shell command is for
}

export const DEFAULT_SETTINGS: SettingsFull = {
  timings: { idleSleepSecs: 180, shortStateSecs: 4, silentWorkSecs: 600, hideAfterSecs: 300 },
  ui: {
    nudgeAfterSecs: 120,
    nudgeCooldownSecs: 600,
    rapidClickCount: 4,
    rapidClickWindowSecs: 3,
    clickHopWhenIdle: true,
    wanderEnabled: true,
    slowRepeatEnabled: true,
    slowRepeatAfterSecs: 600,
    slowRepeatSecs: 300,
    calmErrorCount: 3,
    calmErrorWindowSecs: 300,
  },
  avatar: "bundled",
  poses: {},
  maxPetWindows: 8,
  theme: "system",
  sound: { enabled: false, volume: 50, alerts: true, finished: true, touch: true },
  showCommandDescriptions: false,
};

/** Allowed range for each number the user can type. Same as the bridge's checks. */
export const LIMITS = {
  idleSleepSecs: [10, 86_400],
  shortStateSecs: [1, 60],
  silentWorkSecs: [60, 86_400],
  hideAfterSecs: [0, 86_400],
  nudgeAfterSecs: [5, 86_400],
  nudgeCooldownSecs: [10, 86_400],
  rapidClickCount: [2, 20],
  rapidClickWindowSecs: [1, 60],
  slowRepeatAfterSecs: [60, 86_400],
  slowRepeatSecs: [30, 86_400],
  calmErrorCount: [2, 20],
  calmErrorWindowSecs: [10, 86_400],
  maxPetWindows: [1, 16],
} as const;

export type LimitKey = keyof typeof LIMITS;

/** Clamps a typed number into its range. Non-numbers become the minimum. */
export function clampTo(key: LimitKey, value: number): number {
  const [min, max] = LIMITS[key];
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** A pose that fits the largest grid: row 0-17, start 0-15, frames 1 to the columns left, fps 0.5-12. */
export function clampPose(p: Anim): Anim {
  const row = Math.min(MAX_ROWS - 1, Math.max(0, Math.round(p.row)));
  const start = Math.min(MAX_COLS - 1, Math.max(0, Math.round(p.start)));
  const frames = Math.min(MAX_COLS - start, Math.max(1, Math.round(p.frames)));
  const fps = Number.isFinite(p.fps) ? Math.min(12, Math.max(0.5, p.fps)) : ANIMS.idle.fps;
  return { row, start, frames, fps: Math.round(fps * 10) / 10 };
}

/** The pose the editor shows for a state: the saved one, or the built-in one. */
export function poseShown(poses: SettingsFull["poses"], state: PetState): Anim {
  return poses[state] ?? ANIMS[state];
}

/** Checks a whole draft the same way the bridge does. Returns the first problem, or null. */
export function firstProblem(s: SettingsFull): string | null {
  const t = s.timings;
  if (t.shortStateSecs >= t.silentWorkSecs) return "Task finished time must be less than the working safety time.";
  const values: Record<string, unknown> = { ...t, ...s.ui, maxPetWindows: s.maxPetWindows };
  for (const key of Object.keys(LIMITS) as LimitKey[]) {
    const value = values[key];
    if (typeof value !== "number") continue;
    const [min, max] = LIMITS[key];
    if (value < min || value > max) return `${key} must be between ${min} and ${max}.`;
  }
  for (const state of Object.keys(s.poses) as PetState[]) {
    if (!STATES.includes(state)) return `Unknown state: ${state}.`;
    const p = s.poses[state];
    if (!p) continue;
    if (clampPose(p).row !== p.row || clampPose(p).start !== p.start || clampPose(p).frames !== p.frames)
      return `${state}: pose is outside the sheet.`;
  }
  return null;
}

/** The avatar to give a pet when "Same as above" may be picked (""). Above may show a choice that
 * isn't saved yet: the pet gets what is shown. Otherwise "" keeps following the saved setting. */
export function avatarPicked(pick: string, shown: string, saved: string): string {
  return pick || (shown === saved ? "" : shown);
}

/** What the hatch form sends: a blank name or character is left out, so the app's defaults apply. */
export function hatchRequest(project: string, name: string, avatar: string) {
  return { project, name: name.trim() || null, avatar: avatar || null };
}

/** The numbers outside their range, in LIMITS order, so the screen can mark each field. */
export function outOfRange(s: SettingsFull): LimitKey[] {
  const values: Record<string, unknown> = { ...s.timings, ...s.ui, maxPetWindows: s.maxPetWindows };
  return (Object.keys(LIMITS) as LimitKey[]).filter((key) => {
    const value = values[key];
    const [min, max] = LIMITS[key];
    return typeof value === "number" && !(value >= min && value <= max);
  });
}

/** The footer line: a wrong number first, then the last result, then whether anything is unsaved.
 * "Saved" goes away at the next edit; an error stays. `ok: null` is a plain line. */
export function footerStatus(
  problem: string | null,
  message: { ok: boolean; text: string } | null,
  dirty: boolean,
): { ok: boolean | null; text: string } {
  if (problem) return { ok: false, text: problem };
  if (message && !(message.ok && dirty)) return message;
  return { ok: null, text: dirty ? "Unsaved changes." : "All changes saved." };
}
