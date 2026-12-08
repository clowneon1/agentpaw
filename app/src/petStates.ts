// Pet states from the bridge (lowercase, see app/src-tauri/src/bridge.rs) and how each one looks.

export type PetState = "sleep" | "idle" | "success" | "think" | "work" | "wait" | "error";

export interface Anim {
  row: number; // row in the Code Frenzy Cat sheet (8 columns x 9 rows)
  start: number; // first column in that row
  frames: number; // frames to play, from start
  fps: number;
}

// Rows were chosen by looking at the faces on the sheet (see dev-assets/code-frenzy-cat).
export const ANIMS: Record<PetState, Anim> = {
  idle: { row: 0, start: 0, frames: 3, fps: 4 }, // calm, open eyes
  think: { row: 6, start: 0, frames: 2, fps: 1.5 }, // slow switch between laptop and hand to chin
  work: { row: 7, start: 0, frames: 6, fps: 6 }, // focused on the laptop
  wait: { row: 3, start: 0, frames: 4, fps: 3 }, // paw raised, attention
  success: { row: 2, start: 0, frames: 8, fps: 6 }, // smiling
  error: { row: 5, start: 0, frames: 8, fps: 3 }, // crying
  sleep: { row: 5, start: 5, frames: 2, fps: 0.5 }, // droopy to closed eyes, slow breathing
};

// Summary text shown once the user has acknowledged, or for states without an attention message.
export const SUMMARY: Partial<Record<PetState, string>> = {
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
  project: string; // "" for sessions with no project (the main window)
  state: PetState;
  text: string | null; // for example "desktop-pet: needs your input"; null when unknown
}

/** This window's view from the list. A project with no sessions is asleep. */
export function viewFor(views: PetView[], project: string): PetView {
  return views.find((v) => v.project === project) ?? { project, state: "sleep", text: null };
}

/** The project a window belongs to, as the app set it before the page loaded. Empty if unset. */
export function projectOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Real session text when the bridge has it, otherwise the fixed label. */
export function summaryFor(state: PetState, text: string | null): string | undefined {
  return text ?? SUMMARY[state];
}

/** Any state that a click calms down: everything except idle and sleep. */
export function isBusy(state: PetState): boolean {
  return state !== "idle" && state !== "sleep";
}

/** The pose. After a click, a busy state relaxes into the neutral idle pose. Sleep stays asleep. */
export function poseFor(state: PetState, acknowledged: boolean): PetState {
  return acknowledged && isBusy(state) ? "idle" : state;
}

export interface Bubble {
  title: string | null; // project name, shown on its own line when known
  text: string;
  alert: boolean; // pulses while action is needed and not yet clicked
}

/**
 * The speech bubble.
 * - wait: the random cue until clicked, then the summary.
 * - error: the summary as an alert until clicked.
 * - success: the summary.
 * - think and work: quiet until clicked, then the summary.
 * - idle: nothing. Sleep: "zzz".
 */
export function bubbleFor(
  state: PetState,
  acknowledged: boolean,
  message: string,
  detail: string | null,
): Bubble | null {
  if (state === "wait" && !acknowledged) return { title: null, text: message, alert: true };
  if (state === "idle") return null;
  if ((state === "work" || state === "think") && !acknowledged) return null;

  const full = summaryFor(state, detail);
  if (!full) return null;
  // Session text from the bridge looks like "project: status". Split it for display.
  const cut = detail ? full.indexOf(": ") : -1;
  const title = cut > 0 ? full.slice(0, cut) : null;
  const text = cut > 0 ? full.slice(cut + 2) : full;
  return { title, text, alert: state === "error" && !acknowledged };
}
