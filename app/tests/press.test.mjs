// Run: node --test app/tests/press.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DRAG_THRESHOLD_PX, HOLD_MS, PressTracker } from "../src/press.ts";

const FAR = DRAG_THRESHOLD_PX + 1;

/** A tracker on a fake clock, with a list of what it did. `starts`: whether Windows takes the drag. */
function setup(t, starts = async () => true) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const did = [];
  const on = {
    click: () => did.push("click"),
    hold: () => did.push("hold"),
    letGo: () => did.push("let go"),
    drag: () => (did.push("drag"), starts()),
  };
  return { press: new PressTracker(), on, did, wait: (ms) => t.mock.timers.tick(ms) };
}
const settled = () => new Promise((done) => setImmediate(done));

test("a short press is a click, a long one picks the pet up and puts it down", (t) => {
  const { press, on, did, wait } = setup(t);
  press.down(0, 0, on);
  assert.ok(press.pressing);
  press.up();
  wait(HOLD_MS);
  assert.deepEqual(did, ["click"]);
  press.down(0, 0, on);
  wait(HOLD_MS);
  assert.ok(press.held);
  press.up();
  assert.deepEqual(did, ["click", "hold", "let go"]);
});

test("a drag holds the pet until the app sees the button come up", async (t) => {
  const { press, on, did, wait } = setup(t);
  press.down(0, 0, on);
  press.move(1, 1, true);
  assert.deepEqual(did, [], "a small slip is not a drag");
  press.move(FAR, 0, true);
  press.move(FAR * 2, 0, true);
  await settled();
  wait(HOLD_MS);
  assert.ok(press.held && !press.pressing);
  press.released();
  press.up();
  assert.deepEqual(did, ["hold", "drag", "let go"]);
});

test("a flick that is over before the drag starts lands the pet, and the next drag works", async (t) => {
  let up = true;
  const { press, on, did } = setup(t, async () => !up);
  press.down(0, 0, on);
  press.move(FAR, 0, true);
  await settled();
  assert.deepEqual(did, ["hold", "drag", "let go"]);
  assert.equal(press.held, false);
  up = false;
  press.down(0, 0, on);
  press.move(FAR, 0, true);
  await settled();
  assert.ok(press.held);
});

test("a late answer to an old drag does not drop a new press", async (t) => {
  let answer;
  const { press, on, did } = setup(t, () => new Promise((_, fail) => (answer = fail)));
  press.down(0, 0, on);
  press.move(FAR, 0, true);
  press.up();
  press.down(0, 0, on);
  answer(new Error("too late"));
  await settled();
  assert.ok(press.pressing);
  assert.deepEqual(did, ["hold", "drag", "let go"]);
});

test("a release beside the pet never picks it up, nor drags it when the mouse comes back", (t) => {
  const { press, on, did, wait } = setup(t);
  press.down(0, 0, on);
  press.released(); // the app saw it; the pet did not
  assert.equal(press.pressing, false);
  wait(HOLD_MS * 5);
  press.move(FAR, 0, false);
  assert.deepEqual(did, []);
  press.down(0, 0, on);
  press.move(FAR, 0, false); // back before the app saw it
  wait(HOLD_MS * 5);
  assert.deepEqual(did, []);
});

test("a click counts even when the app sees the release before the page does", (t) => {
  const { press, on, did } = setup(t);
  press.down(0, 0, on);
  press.released();
  press.up();
  assert.deepEqual(did, ["click"]);
});

test("every hold ends in one let go, however the clicks fall", async (t) => {
  const { press, on, did, wait } = setup(t, async () => rand() < 0.5);
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const steps = [
    () => press.down(0, 0, on), () => press.up(), () => press.released(), () => press.cancel(),
    () => press.move(FAR, 0, true), () => press.move(FAR, 0, false), () => wait(HOLD_MS), settled,
  ];
  for (let i = 0; i < 3000; i++) await steps[Math.floor(rand() * steps.length)]();
  press.released();
  press.cancel();
  const count = (what) => did.filter((d) => d === what).length;
  assert.ok(count("hold") > 50);
  assert.equal(count("hold"), count("let go"));
  assert.equal(press.held, false);
});

test("the pet window never uses the drag that can stop working", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("startDragging") && app.includes('"drag_pet"'));
  assert.match(app, /<main [^\n]*onPointerUp=\{\(\) => press\.released\(\)\}/, "a release beside the pet is heard");
});
