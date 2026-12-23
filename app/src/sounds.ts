// The pet's sounds: short, soft tones drawn in code, so there are no sound files. Off until the
// user turns them on (Settings, Sounds). Pure; soundPlayer.ts plays them.

import type { MomentId } from "./moments.ts";
import type { PetState } from "./petStates.ts";

/** Sounds the user can turn on and off together. */
export type SoundGroup = "alerts" | "finished" | "touch";

export interface SoundSettings extends Record<SoundGroup, boolean> {
  enabled: boolean;
  volume: number; // 0-100
}

export interface Note {
  at: number; // seconds from the start
  hz: number;
  to?: number; // slides to this pitch
  secs: number;
  loud: number; // 0-1
}

export type SoundId = "needs-you" | "error" | "finished" | "petted" | "picked-up" | "landing" | "hatched";

export const SOUNDS: Record<SoundId, { group: SoundGroup; notes: Note[] }> = {
  "needs-you": { group: "alerts", notes: [{ at: 0, hz: 587, secs: 0.28, loud: 0.7 }, { at: 0.16, hz: 880, secs: 0.45, loud: 0.8 }] },
  error: { group: "alerts", notes: [{ at: 0, hz: 392, secs: 0.3, loud: 0.6 }, { at: 0.18, hz: 311, secs: 0.45, loud: 0.6 }] },
  finished: {
    group: "finished",
    notes: [{ at: 0, hz: 523, secs: 0.25, loud: 0.6 }, { at: 0.11, hz: 659, secs: 0.25, loud: 0.6 }, { at: 0.22, hz: 784, secs: 0.5, loud: 0.7 }],
  },
  petted: { group: "touch", notes: [{ at: 0, hz: 660, to: 820, secs: 0.16, loud: 0.4 }] },
  "picked-up": { group: "touch", notes: [{ at: 0, hz: 420, to: 600, secs: 0.16, loud: 0.35 }] },
  landing: { group: "touch", notes: [{ at: 0, hz: 260, to: 170, secs: 0.16, loud: 0.5 }] },
  hatched: {
    group: "touch",
    notes: [{ at: 0, hz: 784, secs: 0.2, loud: 0.5 }, { at: 0.1, hz: 988, secs: 0.2, loud: 0.5 }, { at: 0.2, hz: 1319, secs: 0.45, loud: 0.5 }],
  },
};

/** The sound as a state begins. Repeats of a cue are silent, and so are errors in a row (`calm`). */
export function stateSound(state: PetState, calm: boolean): SoundId | null {
  if (state === "wait") return "needs-you";
  if (state === "success") return "finished";
  return state === "error" && !calm ? "error" : null;
}

/** The sound of a moment, if it has one. */
export function momentSound(id: MomentId): SoundId | null {
  if (id === "petted" || id === "tickled" || id === "love") return "petted";
  return id === "picked-up" || id === "landing" || id === "hatched" ? id : null;
}

export function allowed(id: SoundId, s: SoundSettings): boolean {
  return s.enabled && s.volume > 0 && s[SOUNDS[id].group];
}

/** Volume as the ear hears it: half way sounds about half as loud. */
export function gainFor(volume: number): number {
  return (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.5;
}
