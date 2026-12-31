// The pet's inner life (docs/PET-LIFE-PLAN.md): which Page B loop fits the work, which moment
// fits an event, and which code-drawn effect goes with them. Pure, so it can be tested.
// Every choice falls back to the state's own pose when the sheet doesn't have the frames.

import type { PetState } from "./petStates.ts";
import type { MomentId } from "./moments.ts";

export type LoopId = "reading" | "searching" | "focus" | "worried" | "sleepy-owl" | "talk";

/** Loop speeds, frames per second. */
export const LOOP_FPS: Record<LoopId, number> = {
  reading: 4,
  searching: 5,
  focus: 8,
  worried: 4,
  "sleepy-owl": 3,
  talk: 8,
};

const READING_TOOLS = ["Read", "WebFetch", "NotebookRead"];
const SEARCHING_TOOLS = ["Grep", "Glob", "LS", "WebSearch"];

/** Working this long in one go turns typing into deep focus. */
export const FOCUS_AFTER_MS = 3 * 60_000;
/** Waiting for the user this long turns eager waving into a worried look. */
export const WORRIED_AFTER_MS = 2 * 60_000;
/** A finished task this long gets a relieved phew, and a very long one a big celebration. */
export const PHEW_AFTER_MS = 2 * 60_000;
export const CELEBRATE_AFTER_MS = 8 * 60_000;

export interface LoopContext {
  tool: string | null; // the tool in use while working
  busyMs: number; // how long Claude has been thinking or working in one go
  stateMs: number; // how long the current state has lasted
  hour: number; // local hour, 0-23
}

/** The Page B loop that fits what the pet is doing, or null for the state's own pose. */
export function loopFor(state: PetState, ctx: LoopContext): LoopId | null {
  if (state === "work") {
    if (ctx.hour >= 23 || ctx.hour < 5) return "sleepy-owl"; // working late: yawns at the laptop
    if (ctx.tool && READING_TOOLS.includes(ctx.tool)) return "reading";
    if (ctx.tool && SEARCHING_TOOLS.includes(ctx.tool)) return "searching";
    if (ctx.busyMs >= FOCUS_AFTER_MS) return "focus";
    return null;
  }
  if (state === "wait" && ctx.stateMs >= WORRIED_AFTER_MS) return "worried";
  return null;
}

/**
 * When the task Claude is on began, or null between tasks. A failed command does not end it, nor
 * the idle look that follows while Claude thinks on; a new prompt starts a new one.
 */
export function busyStart(since: number | null, from: PetState, live: PetState, now: number): number | null {
  if (live === "success" || live === "sleep") return null;
  if (live === "think" && from !== "work" && from !== "wait") return now;
  return live === "think" || live === "work" ? (since ?? now) : since;
}

/** The moment before "task finished": a phew after a long task, a celebration after a very long one. */
export function successMoment(busyMs: number): MomentId | null {
  if (busyMs >= CELEBRATE_AFTER_MS) return "celebrate";
  if (busyMs >= PHEW_AFTER_MS) return "phew";
  return null;
}

/** A tool failed: the pet winces, and comforts you after `count` failures inside `windowMs`.
 * Returns the failures to remember, which start over once it has comforted you. */
export function toolFailed(
  earlier: number[],
  now: number,
  count: number,
  windowMs: number,
): { times: number[]; moment: "oops" | "comfort" } {
  const times = [...earlier.filter((t) => now - t <= windowMs), now];
  return times.length >= count ? { times: [], moment: "comfort" } : { times, moment: "oops" };
}

/** "YYYY-MM-DD" in local time, for once-a-day moments. */
export function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The first wake-up of the day, in the morning, is a stretch with a mug instead. */
export function isMorningWake(hour: number, lastMorning: string | null, today: string): boolean {
  return hour >= 5 && hour < 12 && lastMorning !== today;
}

/** Petted this many times in the love window: the pet makes a heart. */
export const LOVE_PETS = 5;
export const LOVE_WINDOW_MS = 2 * 60_000;

export function isLove(petTimes: number[], now: number): boolean {
  return petTimes.filter((t) => now - t <= LOVE_WINDOW_MS).length >= LOVE_PETS;
}

/** Idle fidgets, played now and then so an idle pet feels alive. */
export const FIDGETS: MomentId[] = ["scratch", "daydream", "ball", "sneeze"];
/** Wait before a fidget, at random between the two. The first comes well before the pet sleeps. */
export const FIRST_FIDGET_MS = [35_000, 60_000] as const;
export const NEXT_FIDGET_MS = [60_000, 150_000] as const;

/** `rand` is in [0, 1). */
export function fidgetDelay(first: boolean, rand: number): number {
  const [least, most] = first ? FIRST_FIDGET_MS : NEXT_FIDGET_MS;
  return least + rand * (most - least);
}

/** The next fidget among those the sheet has, or null. `rand` is in [0, 1). */
export function pickFidget(available: MomentId[], rand: number): MomentId | null {
  if (available.length === 0) return null;
  return available[Math.min(available.length - 1, Math.floor(rand * available.length))];
}

/** Noticing you: hovering over an idle pet that has been left alone this long. */
export const NOTICE_UNTOUCHED_MS = 60_000;
export const NOTICE_COOLDOWN_MS = 2 * 60_000;

/** A newly hatched pet plays its hatch only within this long of being hatched. */
export const HATCH_FRESH_MS = 2 * 60_000;

export function isFreshHatch(born: number | null | undefined, now: number, seen: string | null): boolean {
  return born != null && now - born >= 0 && now - born < HATCH_FRESH_MS && seen !== String(born);
}

export type EffectId = "heart" | "zzz" | "sparkles" | "sweat" | "confetti";

/** The code-drawn effect that goes with a moment, if any. */
export const MOMENT_EFFECT: Partial<Record<MomentId, EffectId>> = {
  petted: "heart",
  love: "heart",
  comfort: "heart",
  tickled: "sparkles",
  celebrate: "confetti",
  hatched: "confetti",
  phew: "sweat",
  oops: "sweat",
  exhausted: "sweat",
};

/** The effect a state starts with, if any. Sleep's Zzz lasts as long as the sleep. */
export function stateEffect(state: PetState, calm: boolean): EffectId | null {
  if (state === "success") return "sparkles";
  if (state === "error") return calm ? null : "sweat";
  return null;
}

/** How long a one-off effect stays on screen. */
export const EFFECT_MS = 1600;
