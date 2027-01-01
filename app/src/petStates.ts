// Pet states from the bridge (lowercase, see app/src-tauri/src/bridge.rs) and how each one looks.

export type PetState = "sleep" | "idle" | "success" | "think" | "work" | "wait" | "error";

export interface Anim {
  row: number; // row in the sheet (8 columns x 9 rows)
  start: number; // first column in that row
  frames: number; // frames to play, from start
  fps: number;
}

// Default sheet layout (docs/SHEET-PROMPT.md): one row per action, rows 0-6, 8 frames each.
// Rows 7 and 8 are free. Users can point any action at any cells in Settings > Poses.
export const ANIMS: Record<PetState, Anim> = {
  idle: { row: 0, start: 0, frames: 8, fps: 4 }, // calm, breathing, blinking
  sleep: { row: 1, start: 0, frames: 8, fps: 2 }, // eyes closed, slow breathing
  think: { row: 2, start: 0, frames: 8, fps: 3 }, // paw on chin, looking up
  work: { row: 3, start: 0, frames: 8, fps: 8 }, // typing on the laptop
  wait: { row: 4, start: 0, frames: 8, fps: 4 }, // paw raised, waving for attention
  success: { row: 5, start: 0, frames: 8, fps: 8 }, // happy, celebrating
  error: { row: 6, start: 0, frames: 8, fps: 4 }, // upset, teary
};

// Summary text shown once the user has acknowledged, or for states without an attention message.
export const SUMMARY: Partial<Record<PetState, string>> = {
  think: "Thinking",
  work: "Working",
  success: "Task finished",
  wait: "Action required: check Claude Code",
  error: "Error: check Claude Code",
  sleep: "zzz",
};

export const ALERT_STATES: PetState[] = ["wait", "error"];

export const STATES: PetState[] = ["sleep", "idle", "success", "think", "work", "wait", "error"];

/** Saved poses (from settings) over the built-in ones. A state with no saved pose keeps its default. */
export function resolveAnims(saved: Partial<Record<PetState, Anim>> | undefined): Record<PetState, Anim> {
  const out = { ...ANIMS };
  for (const state of STATES) {
    const pose = saved?.[state];
    if (pose) out[state] = { row: pose.row, start: pose.start, frames: pose.frames, fps: pose.fps };
  }
  return out;
}

// What the bridge sends, one per project (see PetView in app/src-tauri/src/bridge.rs).
export interface PetView {
  project: string; // the hatched project this pet belongs to
  state: PetState;
  text: string | null; // for example "editing App.tsx"; null when unknown
  name?: string | null; // the pet's name, for example "Mochi"
  avatar?: string | null; // a hatched pet's own avatar id; null uses the avatar setting
  tool?: string | null; // the tool in use while working ("Read", "Grep"); never its input
  born?: number | null; // when the pet was hatched, ms since 1970
  size?: number | null; // how large it is, in percent; missing is 100
  hidden?: boolean; // the user hid it, and Claude does not need them now
  failure?: number | null; // the latest failed tool; grows with each one
}

/** This window's view from the list. A project with no sessions is asleep. */
export function viewFor(views: PetView[], project: string): PetView {
  return views.find((v) => v.project === project) ?? { project, state: "sleep", text: null };
}

/** The project a window belongs to, as the app set it before the page loaded. Empty if unset. */
export function projectOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The starter pet's place among the projects: it shows the projects without their own pet. */
export const STARTER = "*";

/** What a waiting pet says until clicked. The starter pet names the project instead of `message`. */
export function waitMessage(project: string, detail: string | null, message: string): string {
  return project === STARTER && detail ? detail : message;
}

/** Real session text when the bridge has it, otherwise the fixed label. */
export function summaryFor(state: PetState, text: string | null): string | undefined {
  return text ?? SUMMARY[state];
}

/** How long a message from `agentpaw say` stays up. */
export const SAY_MS = 6000;

/** The pose for a message: the paw-raised wave. */
export const SAY_POSE: PetState = "wait";

/** The bubble for a message from `agentpaw say`: calm, under the pet's name. */
export function sayBubble(text: string, name: string | null = null): Bubble {
  return { title: name || null, text, alert: false };
}

/** True if a message is for this window. A message with no project is for every pet. */
export function saidTo(said: { project: string }, project: string): boolean {
  return said.project === "" || said.project === project;
}

/**
 * Gentle movement drawn by the app on top of the frames, so even a sheet whose frames barely
 * differ looks alive: breathing, a head tilt, a typing bob. Success has its hop instead.
 */
export const LIFE: Record<PetState, string | null> = {
  sleep: "breathe-slow",
  idle: "breathe",
  think: "tilt",
  work: "bob",
  wait: "bounce",
  error: "droop",
  success: null,
};

/** Any state that a click calms down: everything except idle and sleep. */
export function isBusy(state: PetState): boolean {
  return state !== "idle" && state !== "sleep";
}

/** The pose. After a click, a busy state relaxes into the neutral idle pose. Sleep stays asleep. */
export function poseFor(state: PetState, acknowledged: boolean): PetState {
  return acknowledged && isBusy(state) ? "idle" : state;
}

export interface Bubble {
  title: string | null; // the pet's name, shown on its own line when known
  text: string;
  alert: boolean; // pulses while action is needed and not yet clicked
}

/**
 * The speech bubble.
 * - wait: the random cue until clicked, then the summary.
 * - error: the summary as an alert until clicked.
 * - success: the summary.
 * - think and work: the stage ("editing App.tsx"), calm, the whole time.
 * - idle: nothing. Sleep: "zzz".
 */
export function bubbleFor(
  state: PetState,
  acknowledged: boolean,
  message: string,
  detail: string | null,
  name: string | null = null,
): Bubble | null {
  const title = name || null;
  if (state === "wait" && !acknowledged) return { title, text: message, alert: true };
  if (state === "idle") return null;

  const text = summaryFor(state, detail);
  if (!text) return null;
  return { title, text, alert: state === "error" && !acknowledged };
}
