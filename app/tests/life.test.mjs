// Run: node --test app/tests/life.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CELEBRATE_AFTER_MS,
  FIDGETS,
  FOCUS_AFTER_MS,
  HATCH_FRESH_MS,
  LOOP_FPS,
  LOVE_PETS,
  EFFECT_MS,
  MOMENT_EFFECT,
  PHEW_AFTER_MS,
  WORRIED_AFTER_MS,
  busyStart,
  dayOf,
  fidgetDelay,
  isFreshHatch,
  isLove,
  isMorningWake,
  loopFor,
  pickFidget,
  stateEffect,
  successMoment,
  toolFailed,
} from "../src/life.ts";
import { eggGrid, eggMs, pickEggRow, CSS_EGG_MS } from "../src/eggs.ts";
import { ACTIONS } from "../src/actions.ts";
import { MOMENTS } from "../src/moments.ts";
import { CALM_ERRORS, NUDGE } from "../src/config.ts";

const day = { tool: null, busyMs: 0, stateMs: 0, hour: 14 };

test("working reads, searches, focuses, or yawns late at night", () => {
  assert.equal(loopFor("work", { ...day, tool: "Read" }), "reading");
  assert.equal(loopFor("work", { ...day, tool: "WebFetch" }), "reading");
  assert.equal(loopFor("work", { ...day, tool: "Grep" }), "searching");
  assert.equal(loopFor("work", { ...day, tool: "Edit" }), null, "editing types on the laptop");
  assert.equal(loopFor("work", { ...day, tool: "Edit", busyMs: FOCUS_AFTER_MS }), "focus");
  assert.equal(loopFor("work", { ...day, tool: "Read", hour: 1 }), "sleepy-owl");
  assert.equal(loopFor("think", { ...day, hour: 1 }), null);
});

test("waiting long turns worried; other states keep their own pose", () => {
  assert.equal(loopFor("wait", { ...day, stateMs: WORRIED_AFTER_MS - 1 }), null);
  assert.equal(loopFor("wait", { ...day, stateMs: WORRIED_AFTER_MS }), "worried");
  for (const s of ["idle", "sleep", "success", "error"]) assert.equal(loopFor(s, { ...day, stateMs: 1e9 }), null);
});

test("every loop is a Page B action with a speed", () => {
  for (const id of Object.keys(LOOP_FPS)) {
    const action = ACTIONS.find((a) => a.id === id);
    assert.ok(action && action.page === 1, id);
  }
});

test("long tasks end with a phew, very long ones with a celebration", () => {
  assert.equal(successMoment(PHEW_AFTER_MS - 1), null);
  assert.equal(successMoment(PHEW_AFTER_MS), "phew");
  assert.equal(successMoment(CELEBRATE_AFTER_MS), "celebrate");
});

/** When the task began, after each state in turn, a second apart from 1. */
const began = (...states) => {
  let since = null, from = "sleep";
  states.forEach((live, i) => ([since, from] = [busyStart(since, from, live, i + 1), live]));
  return since;
};

test("a failed command does not start a long task over", () => {
  assert.equal(began("think", "work", "wait", "work"), 1);
  assert.equal(began("think", "work", "error", "work"), 1);
  assert.equal(began("think", "work", "error", "idle", "work"), 1, "Claude thought on after the error");
  assert.equal(began("think", "work", "error", "idle"), 1, "it may finish from here too");
  assert.equal(began("idle", "work"), 2, "the app started mid-task");
});

test("a finished or left task is over, and a new prompt starts a new one", () => {
  assert.equal(began("think", "work", "success"), null);
  assert.equal(began("think", "work", "error", "idle", "sleep"), null);
  assert.equal(began("think", "work", "error", "idle", "think"), 5);
  assert.equal(began("think", "work", "idle", "think", "work"), 4, "interrupted, then asked again");
  assert.equal(began("think", "work", "think"), 1, "a prompt added while it works");
});

test("a failed tool makes the pet wince, and every third in a while comfort you", () => {
  const { count, windowMs } = CALM_ERRORS;
  let times = [];
  const fail = (now) => {
    const r = toolFailed(times, now, count, windowMs);
    times = r.times;
    return r.moment;
  };
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(fail), ["oops", "oops", "comfort", "oops", "oops", "comfort"]);
  assert.deepEqual([1, 2, 3].map((i) => fail(i * (windowMs + 1000))), ["oops", "oops", "oops"], "far apart");
});

test("the first fidget comes 35 to 60 seconds in, later ones less often", () => {
  assert.deepEqual([fidgetDelay(true, 0), fidgetDelay(true, 1)], [35_000, 60_000]);
  assert.deepEqual([fidgetDelay(false, 0), fidgetDelay(false, 1)], [60_000, 150_000]);
  assert.ok(fidgetDelay(true, 1) < NUDGE.afterIdleMs, "before the nudge, and so before sleep");
});

test("the morning stretch comes once a day, in the morning", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 9)), "2026-01-05");
  assert.ok(isMorningWake(8, null, "2026-01-05"));
  assert.ok(isMorningWake(8, "2026-01-04", "2026-01-05"));
  assert.equal(isMorningWake(8, "2026-01-05", "2026-01-05"), false);
  assert.equal(isMorningWake(14, null, "2026-01-05"), false);
  assert.equal(isMorningWake(4, null, "2026-01-05"), false);
});

test("lots of pets in a short while make a heart", () => {
  const now = 1_000_000;
  const pets = Array.from({ length: LOVE_PETS }, (_, i) => now - i * 1000);
  assert.ok(isLove(pets, now));
  assert.equal(isLove(pets.slice(1), now), false);
  assert.equal(isLove(pets.map((t) => t - 10 * 60_000), now), false, "old pets don't count");
});

test("fidgets are personality moments, picked at random from those the sheet has", () => {
  for (const f of FIDGETS) assert.equal(ACTIONS.find((a) => a.id === f).page, 1, f);
  assert.equal(pickFidget([], 0.5), null);
  assert.equal(pickFidget(["scratch", "ball"], 0), "scratch");
  assert.equal(pickFidget(["scratch", "ball"], 0.99), "ball");
});

test("a hatch plays once, and only right after hatching", () => {
  const born = 5_000_000;
  assert.ok(isFreshHatch(born, born + 1000, null));
  assert.equal(isFreshHatch(born, born + 1000, String(born)), false, "already seen");
  assert.ok(isFreshHatch(born, born + 1000, "123"), "an older hatch was seen");
  assert.equal(isFreshHatch(born, born + HATCH_FRESH_MS, null), false, "too old");
  assert.equal(isFreshHatch(null, born, null), false);
});

test("egg sheets: 16 frames a row, rows are eggs, any row at random", () => {
  assert.deepEqual(eggGrid(3072, 208 * 2 * 3), { frameW: 192, frameH: 208, rows: 6 });
  assert.deepEqual(eggGrid(1536, 104 * 4), { frameW: 96, frameH: 104, rows: 4 });
  assert.equal(eggGrid(1000, 500), null);
  assert.equal(pickEggRow(4, 0), 0);
  assert.equal(pickEggRow(4, 0.999), 3);
  assert.equal(eggMs(null), CSS_EGG_MS);
});

test("effects: each moment effect and state effect is drawn in App.css", () => {
  const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
  const ids = new Set([...Object.values(MOMENT_EFFECT), "zzz", stateEffect("success", false), stateEffect("error", false)]);
  for (const id of ids) assert.ok(css.includes(`.fx-${id} span`), id);
  assert.equal(stateEffect("error", true), null, "calm errors don't sweat");
  for (const id of Object.keys(MOMENT_EFFECT)) assert.ok(MOMENTS[id], id);
  for (const spec of Object.values(MOMENTS)) if (spec.fallback) assert.ok(css.includes(`.${spec.fallback} {`), spec.fallback);
});

test("a pat makes one drawn heart, gone before its time is up", () => {
  const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.equal(MOMENT_EFFECT.petted, "heart");
  assert.equal(app.match(/const HEART = \(([\s\S]*?)\n\);/)[1].match(/<span/g).length, 1);
  assert.match(app, /id === "heart" \? HEART : Array/);
  const seconds = Number(css.match(/animation: fx-heart ([\d.]+)s/)[1]);
  assert.ok(seconds * 1000 < EFFECT_MS, `${seconds}s`);
});
