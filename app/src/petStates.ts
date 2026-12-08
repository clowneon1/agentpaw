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

// What the bridge sends with each state change (see PetView in app/src-tauri/src/bridge.rs).
export interface PetView {
  state: PetState;
  text: string | null; // for example "desktop-pet: needs your input"; null when unknown
}

/** Real session text when the bridge has it, otherwise the fixed label. */
export function summaryFor(state: PetState, text: string | null): string | undefined {
  return text ?? SUMMARY[state];
}
