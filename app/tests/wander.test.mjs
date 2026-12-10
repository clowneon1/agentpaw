// Run: node --test app/tests/wander.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { WALK_MIN_PX, WALK_SPEED, planWalk, walkAt } from "../src/wander.ts";

const AREA = { left: 0, right: 1920 };

test("a walk goes the way it picked when there is room", () => {
  const right = planWalk(800, 256, AREA, 1, 0, 0.9);
  assert.equal(right.dir, 1);
  assert.equal(right.to, 800 + WALK_MIN_PX);
  const left = planWalk(800, 256, AREA, 1, 0, 0.1);
  assert.deepEqual(left, { from: 800, to: 800 - WALK_MIN_PX, dir: -1 });
});

test("near an edge it turns around, and never leaves the monitor", () => {
  const atRight = planWalk(1920 - 256 - 10, 256, AREA, 1, 0.5, 0.9);
  assert.equal(atRight.dir, -1, "no room on the right");
  const far = planWalk(30, 256, AREA, 1, 0.99, 0.1);
  assert.equal(far.dir, 1, "no room on the left");
  for (const x of [0, 50, 900, 1600, 1664]) {
    for (const r of [0, 0.5, 0.99]) {
      const walk = planWalk(x, 256, AREA, 1, r, r);
      if (walk) assert.ok(walk.to >= AREA.left && walk.to + 256 <= AREA.right, `${x} ${r}`);
    }
  }
});

test("no walk when the monitor is too narrow; distances scale with the display", () => {
  assert.equal(planWalk(0, 256, { left: 0, right: 256 + WALK_MIN_PX - 1 }, 1, 0.5, 0.9), null);
  const hidpi = planWalk(800, 512, { left: 0, right: 3840 }, 2, 0, 0.9);
  assert.equal(hidpi.to - hidpi.from, WALK_MIN_PX * 2);
});

test("the window moves at walking speed and stops at the end", () => {
  const walk = { from: 100, to: 300, dir: 1 };
  assert.deepEqual(walkAt(walk, 0, 1), { x: 100, done: false });
  assert.deepEqual(walkAt(walk, 1000, 1), { x: 100 + WALK_SPEED, done: false });
  assert.deepEqual(walkAt(walk, 60_000, 1), { x: 300, done: true });
  assert.deepEqual(walkAt({ from: 300, to: 100, dir: -1 }, 1000, 2), { x: 300 - WALK_SPEED * 2, done: false });
});
