// Attention cues: what the cat does and says when it needs the user.
// Messages are static for now. They are picked at random and can later become templates.

import type { PetState } from "./petStates";

export const ATTENTION_MESSAGES: readonly string[] = [
  "Hey, over here!",
  "Psst, need you",
  "Quick question!",
  "Got a sec?",
  "Your turn!",
  "Hello?!",
  "Look over here",
  "Ready when you are",
  "Something needs you",
  "Little help?",
  "Pssst!",
  "Check me out!",
  "Tap me when ready",
  "Hmm, one thing?",
  "Over here, friend",
  "Ahem!",
];

/** Random pick. `rng` returns a number in [0, 1); injected so tests are deterministic. */
export function pickMessage(messages: readonly string[], rng: () => number = Math.random): string {
  const index = Math.min(messages.length - 1, Math.floor(rng() * messages.length));
  return messages[index];
}

export interface Cue {
  hops: number; // hop animations per cue
  repeatMs: number | null; // repeat the cue until clicked, or null for once
}

export function cueFor(state: PetState): Cue {
  switch (state) {
    case "wait":
      return { hops: 2, repeatMs: 60_000 };
    case "error":
      return { hops: 1, repeatMs: 60_000 };
    case "success":
      return { hops: 1, repeatMs: null };
    default:
      return { hops: 0, repeatMs: null };
  }
}

/** True while the cue should keep repeating: it needs action and the user hasn't clicked. */
export function needsAttention(state: PetState, acknowledged: boolean): boolean {
  return (state === "wait" || state === "error") && !acknowledged;
}

/**
 * Idle nudge: one subtle cue when the pet is idle and untouched for long enough.
 * `idleMs` is the time since the last click on the pet. `sinceNudgeMs` is the time since the
 * last nudge, or null if there hasn't been one. Work and attention states never nudge.
 */
export function shouldNudge(
  state: PetState,
  idleMs: number,
  sinceNudgeMs: number | null,
  afterIdleMs: number,
  cooldownMs: number,
): boolean {
  if (state !== "idle") return false;
  if (idleMs < afterIdleMs) return false;
  return sinceNudgeMs === null || sinceNudgeMs >= cooldownMs;
}

/**
 * When the nudge comes: the configured time, but never later than two thirds of the way to
 * sleep, so an idle pet always nudges once before it falls asleep.
 */
export function nudgeAfterMs(configuredMs: number, idleSleepMs: number): number {
  return Math.min(configuredMs, Math.round((idleSleepMs * 2) / 3));
}

/**
 * How long until a sleeping pet fades away, or null if it should stay. Only sleep fades, and
 * not while it is saying something. `hideAfterMs` 0 means never. `now`: the user asked for it
 * ("Hide sleeping pets").
 */
export function fadeAfterMs(state: PetState, hideAfterMs: number, saying: boolean, now = false): number | null {
  if (now && state === "sleep") return 0;
  return state === "sleep" && hideAfterMs > 0 && !saying ? hideAfterMs : null;
}

/** Repeat interval for an attention cue. Slows down once the cue has gone unanswered long enough. */
export function repeatIntervalMs(
  baseMs: number,
  elapsedMs: number,
  slowAfterMs: number,
  slowMs: number,
  slowingOn: boolean,
): number {
  return slowingOn && elapsedMs >= slowAfterMs ? slowMs : baseMs;
}

/** True when `count` or more clicks fall inside the last `windowMs`. Include the current click. */
export function isRapidClicks(clickTimes: number[], now: number, count: number, windowMs: number): boolean {
  return clickTimes.filter((t) => now - t <= windowMs).length >= count;
}

/** True when `count` or more error events fall inside the last `windowMs`. */
export function isRepeatedErrors(errorTimes: number[], now: number, count: number, windowMs: number): boolean {
  return errorTimes.filter((t) => now - t <= windowMs).length >= count;
}
