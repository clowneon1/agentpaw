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
