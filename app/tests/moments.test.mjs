// Run: node --test app/tests/moments.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MOMENTS,
  MAX_LEAN,
  clickMoment,
  hidesBubble,
  isTouch,
  leanFor,
  momentAnim,
  momentMs,
  playable,
  returnMoment,
  transitionMoment,
  wokenState,
} from "../src/moments.ts";
import { INTERACTION } from "../src/config.ts";
import { ACTIONS } from "../src/actions.ts";

const CLASSIC = { cols: 8, rows: 9 };
const PAGE_A = { cols: 16, rows: 9 };

test("every moment is a sheet action: life and touch on Page A's right half, the rest on Page B", () => {
  for (const id of Object.keys(MOMENTS)) {
    const action = ACTIONS.find((a) => a.id === (MOMENTS[id].frames ?? id));
    assert.ok(action, id);
    if (action.page === 0 && id !== "hatched" && !MOMENTS[id].frames) assert.equal(action.half, 1, id);
  }
});

test("a 16-column sheet plays the moment's own frames; a classic sheet has none", () => {
  assert.deepEqual(momentAnim("petted", PAGE_A), { row: 4, start: 8, frames: 8, fps: MOMENTS.petted.fps });
  assert.deepEqual(momentAnim("picked-up", PAGE_A), { row: 6, start: 8, frames: 8, fps: MOMENTS["picked-up"].fps });
  assert.equal(momentAnim("petted", CLASSIC), null);
});

test("touch moments still show on a classic sheet, drawn in code; falling asleep is skipped", () => {
  for (const id of ["petted", "tickled", "picked-up", "landing", "wake-up"]) assert.ok(playable(id, CLASSIC), id);
  assert.equal(playable("fall-asleep", CLASSIC), false);
  assert.ok(playable("fall-asleep", PAGE_A));
});

test("moments last their frames, or the fallback time; held moments wait to be ended", () => {
  assert.equal(momentMs("petted", PAGE_A), Math.round((8 * 1000) / MOMENTS.petted.fps));
  assert.equal(momentMs("tickled", PAGE_A), Math.round((2 * 8 * 1000) / MOMENTS.tickled.fps));
  assert.equal(momentMs("petted", CLASSIC), MOMENTS.petted.fallbackMs);
  assert.equal(momentMs("picked-up", PAGE_A), null);
  assert.equal(momentMs("picked-up", CLASSIC), null);
  for (const id of Object.keys(MOMENTS)) {
    const ms = momentMs(id, PAGE_A);
    assert.ok(ms === null || ms < 3000, `${id} is short`);
  }
});

test("a worn-out pet plays the phew frames slowly, or droops in code without them", () => {
  const full = { cols: 16, rows: 18 };
  assert.deepEqual(momentAnim("exhausted", full), { ...momentAnim("phew", full), fps: MOMENTS.exhausted.fps });
  assert.ok(momentMs("exhausted", full) > momentMs("phew", full));
  assert.ok(playable("exhausted", CLASSIC) && playable("exhausted", PAGE_A));
  assert.ok(INTERACTION.tiredClickCount > INTERACTION.rapidClickCount, "tickles come first");
});

test("a wince plays on every sheet, and is no reaction to touch", () => {
  assert.deepEqual(momentAnim("oops", CLASSIC), { row: 6, start: 0, frames: 8, fps: MOMENTS.oops.fps });
  assert.equal(hidesBubble("oops", false), false);
  assert.ok(isTouch("petted") && !isTouch("oops") && !isTouch(null));
});

test("a click pets the pet in every awake state, tickles when nagged, and wakes a sleeper", () => {
  for (const state of ["idle", "think", "work", "wait", "success", "error"]) {
    assert.deepEqual(clickMoment(state, false, true), { wake: false, moment: "petted" }, state);
    assert.deepEqual(clickMoment(state, true, true), { wake: false, moment: "tickled" }, state);
  }
  assert.deepEqual(clickMoment("sleep", false, true), { wake: true, moment: null });
  assert.deepEqual(clickMoment("sleep", true, false), { wake: true, moment: null }, "nagging always wakes");
  assert.deepEqual(clickMoment("idle", false, false), { wake: false, moment: null }, "idle reactions can be turned off");
  assert.deepEqual(clickMoment("work", false, false), { wake: false, moment: "petted" }, "busy states always react");
});

test("moments between states: falling asleep from idle, waking up from sleep", () => {
  assert.equal(transitionMoment("idle", "sleep"), "fall-asleep");
  assert.equal(transitionMoment("sleep", "idle"), "wake-up");
  assert.equal(transitionMoment("sleep", "work"), "wake-up");
  assert.equal(transitionMoment("work", "sleep"), null);
  assert.equal(transitionMoment("idle", "work"), null);
  assert.equal(transitionMoment("think", "work"), "start-work", "the first tool after a prompt");
  assert.equal(transitionMoment("idle", "idle"), null);
});

test("a faded pet pops in, unless it comes back because it wakes up", () => {
  assert.equal(returnMoment("sleep", false), "pop-in");
  assert.equal(returnMoment("wait", true), "pop-in", "hidden while awake");
  for (const live of ["idle", "think", "work", "wait"]) {
    assert.equal(returnMoment(live, false), null, live);
    assert.equal(transitionMoment("sleep", live), "wake-up", live);
  }
});

test("a woken pet stays awake for the idle time, and Claude's own state always wins", () => {
  const t = 1_000_000;
  assert.equal(wokenState("sleep", null, t, 180_000), "sleep");
  assert.equal(wokenState("sleep", t, t + 1000, 180_000), "idle");
  assert.equal(wokenState("sleep", t, t + 180_000, 180_000), "sleep");
  assert.equal(wokenState("work", t, t + 1000, 180_000), "work");
  assert.equal(wokenState("wait", null, t, 180_000), "wait");
});

test("a held pet leans against the movement, up to a limit", () => {
  assert.equal(leanFor(0), 0);
  assert.ok(leanFor(10) > 0, "carried right: feet swing left (clockwise)");
  assert.ok(leanFor(-10) < 0);
  assert.equal(leanFor(1000), MAX_LEAN);
  assert.equal(leanFor(-1000), -MAX_LEAN);
});

test("every code-drawn moment has its animation in App.css, and reduced motion turns them off", () => {
  const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
  for (const spec of Object.values(MOMENTS)) {
    if (spec.fallback) assert.ok(css.includes(`.${spec.fallback} {`), spec.fallback);
  }
  const reduced = css.slice(css.indexOf("prefers-reduced-motion"));
  assert.ok(reduced.includes(".pet-life") && reduced.includes(".pet-lean"));
});

test("the bubble makes room while the pet is touched, but not for alerts or its own moments", () => {
  for (const id of ["petted", "tickled", "love", "exhausted", "picked-up", "landing"]) {
    assert.equal(hidesBubble(id, false), true, id);
    assert.equal(hidesBubble(id, true), false, `${id}, with an alert`);
  }
  for (const id of [null, "wake-up", "start-work", "celebrate", "notice", "friend"]) assert.equal(hidesBubble(id, false), false, String(id));
});
