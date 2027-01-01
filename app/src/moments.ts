// Moments: short animations played on top of the pet's live state (docs/PET-LIFE-PLAN.md).
// Touch (petted, tickled), drag (picked up, landing) and the moments between states (falls
// asleep, wakes up). The live state keeps updating underneath, so when a moment ends the pet
// shows the newest state, never an old one.
//
// A moment plays its frames when the sheet has them (the right half of Page A, 16 columns).
// Otherwise a few play a small movement drawn in code, so every sheet reacts to touch.

import { ACTIONS, onSheet, startColumn } from "./actions.ts";
import type { Anim, PetState } from "./petStates.ts";

export type MomentId =
  // Page A, life and touch
  | "petted"
  | "tickled"
  | "picked-up"
  | "landing"
  | "exhausted"
  | "wake-up"
  | "fall-asleep"
  | "pop-in"
  | "bye"
  | "notice"
  | "hatched"
  // Page B, feelings about the work
  | "start-work"
  | "phew"
  | "celebrate"
  | "comfort"
  | "oops"
  // Page B, personality and rhythm
  | "morning"
  | "love"
  | "friend"
  | "scratch"
  | "daydream"
  | "ball"
  | "sneeze";

interface MomentSpec {
  fps: number;
  plays: number; // times the 8 frames play; 0 = held until ended (picked up)
  fallback: string | null; // CSS class for sheets without the frames; null skips the moment
  fallbackMs: number; // how long the fallback lasts (held moments ignore it)
  frames?: string; // the sheet action it plays, when that is not its own name
}

export const MOMENTS: Record<MomentId, MomentSpec> = {
  petted: { fps: 6, plays: 1, fallback: "moment-petted", fallbackMs: 900 },
  tickled: { fps: 10, plays: 2, fallback: "moment-tickled", fallbackMs: 700 },
  "picked-up": { fps: 4, plays: 0, fallback: "moment-held", fallbackMs: 0 },
  landing: { fps: 10, plays: 1, fallback: "moment-landing", fallbackMs: 450 },
  exhausted: { fps: 3, plays: 1, fallback: "moment-tired", fallbackMs: 2700, frames: "phew" },
  "wake-up": { fps: 8, plays: 1, fallback: "moment-wake", fallbackMs: 600 },
  "fall-asleep": { fps: 5, plays: 1, fallback: null, fallbackMs: 0 },
  "pop-in": { fps: 10, plays: 1, fallback: "moment-pop", fallbackMs: 500 },
  bye: { fps: 6, plays: 1, fallback: null, fallbackMs: 0 },
  notice: { fps: 8, plays: 1, fallback: null, fallbackMs: 0 },
  hatched: { fps: 5, plays: 1, fallback: "moment-pop", fallbackMs: 700 },
  "start-work": { fps: 10, plays: 1, fallback: null, fallbackMs: 0 },
  phew: { fps: 6, plays: 1, fallback: null, fallbackMs: 0 },
  celebrate: { fps: 10, plays: 2, fallback: "moment-celebrate", fallbackMs: 1000 },
  comfort: { fps: 3, plays: 1, fallback: null, fallbackMs: 0 },
  oops: { fps: 4, plays: 1, fallback: null, fallbackMs: 0, frames: "error" },
  morning: { fps: 6, plays: 1, fallback: "moment-wake", fallbackMs: 600 },
  love: { fps: 6, plays: 1, fallback: "moment-petted", fallbackMs: 900 },
  friend: { fps: 8, plays: 1, fallback: null, fallbackMs: 0 },
  scratch: { fps: 8, plays: 1, fallback: null, fallbackMs: 0 },
  daydream: { fps: 4, plays: 1, fallback: null, fallbackMs: 0 },
  ball: { fps: 8, plays: 1, fallback: null, fallbackMs: 0 },
  sneeze: { fps: 10, plays: 1, fallback: null, fallbackMs: 0 },
};

const FRAMES = 8;

/** The 8 frames of any sheet action at this speed, or null when the sheet doesn't have them. */
export function actionAnim(id: string, sheet: { cols: number; rows: number }, fps: number): Anim | null {
  const action = ACTIONS.find((a) => a.id === id);
  if (!action || !onSheet(action, sheet)) return null;
  return { row: action.row, start: startColumn(action), frames: FRAMES, fps };
}

/** The frames for a moment on this sheet, or null when the sheet doesn't have them. */
export function momentAnim(id: MomentId, sheet: { cols: number; rows: number }): Anim | null {
  return actionAnim(MOMENTS[id].frames ?? id, sheet, MOMENTS[id].fps);
}

/** True if the moment shows anything on this sheet: its frames or its code-drawn movement. */
export function playable(id: MomentId, sheet: { cols: number; rows: number }): boolean {
  return momentAnim(id, sheet) !== null || MOMENTS[id].fallback !== null;
}

/** How long one moment lasts in ms, or null for a held moment that something else ends. */
export function momentMs(id: MomentId, sheet: { cols: number; rows: number }): number | null {
  const spec = MOMENTS[id];
  if (spec.plays === 0) return null;
  return momentAnim(id, sheet) ? Math.round((spec.plays * FRAMES * 1000) / spec.fps) : spec.fallbackMs;
}

/**
 * What a click does. A sleeping pet wakes up (on this window only; Claude's state is not
 * touched). Otherwise the pet is petted, or tickled when it is being clicked again and again.
 * `reactWhenIdle` off keeps an idle pet still, as the old "hop when clicked" setting did.
 */
export function clickMoment(live: PetState, rapid: boolean, reactWhenIdle: boolean): { wake: boolean; moment: MomentId | null } {
  if (live === "sleep") return { wake: true, moment: null }; // wake-up plays as the state changes
  if (live === "idle" && !reactWhenIdle) return { wake: false, moment: null };
  return { wake: false, moment: rapid ? "tickled" : "petted" };
}

const TOUCH: readonly MomentId[] = ["petted", "tickled", "love", "exhausted", "picked-up", "landing"];

/** True for the pet's reactions to the user's hand. */
export function isTouch(moment: MomentId | null): boolean {
  return moment !== null && TOUCH.includes(moment);
}

/**
 * True while the bubble makes room for the user's touch: petting, tickling, wearing out, carrying and landing.
 * It comes back when the reaction ends. An alert or a message from the pet (`mustShow`) stays.
 */
export function hidesBubble(moment: MomentId | null, mustShow: boolean): boolean {
  return isTouch(moment) && !mustShow;
}

/** The moment between two live states, if any. */
export function transitionMoment(from: PetState, to: PetState): MomentId | null {
  if (from === to) return null;
  if (to === "sleep") return from === "idle" ? "fall-asleep" : null;
  if (from === "sleep") return "wake-up";
  if (from === "think" && to === "work") return "start-work"; // the first tool after a prompt
  return null;
}

/** The moment a faded pet comes back with. One that wakes up already plays that; one the user hid
 * may have been awake all along. */
export function returnMoment(live: PetState, wasHidden: boolean): MomentId | null {
  return live === "sleep" || wasHidden ? "pop-in" : null;
}

/**
 * The state a pet shows. A pet woken by touch stays awake (idle) for the idle-sleep time from
 * the touch, then falls asleep again. Any real state from Claude wins over it.
 */
export function wokenState(state: PetState, wokenAt: number | null, now: number, idleSleepMs: number): PetState {
  if (state !== "sleep" || wokenAt === null) return state;
  return now - wokenAt < idleSleepMs ? "idle" : "sleep";
}

/** Most a held pet leans, in degrees. */
export const MAX_LEAN = 6;

/**
 * How far a held pet leans while its window moves `dx` pixels to the right since the last
 * move: it hangs from the scruff, so the body swings back against the movement. Positive is
 * clockwise (feet to the left).
 */
export function leanFor(dx: number): number {
  const lean = dx * 0.2;
  return Math.max(-MAX_LEAN, Math.min(MAX_LEAN, lean));
}
