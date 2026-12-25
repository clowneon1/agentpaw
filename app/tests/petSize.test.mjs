// Run: node --test app/tests/petSize.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PET_SIZE, petLayout, roomLayout, sizeForKey, toStep } from "../src/petSize.ts";

const sizes = Array.from({ length: 31 }, (_, i) => 50 + i * 5);

test("a pet of normal size has the window it always had", () => {
  assert.deepEqual(petLayout(100, false).window, { w: 256, h: 256 });
  assert.deepEqual(petLayout(100, true), {
    window: { w: 400, h: 300 }, left: 56, top: 50, feet: { x: 128, y: 206 }, menuLeft: 212, menuTop: 16,
  });
});

test("at every size the pet and the menu fit, and opening the menu moves nothing", () => {
  for (const percent of sizes) {
    const [closed, open] = [petLayout(percent, false), petLayout(percent, true)];
    assert.ok(closed.window.w >= 256, "room for the bubble");
    assert.ok(closed.left >= 0 && closed.left + 1.44 * percent <= closed.window.w);
    assert.deepEqual([open.left, open.top, open.feet], [closed.left, closed.top, closed.feet]);
    assert.ok(open.menuLeft + 184 <= open.window.w && open.window.h >= closed.window.h);
  }
});

test("while sliding, the feet and the menu keep their places on screen, and every size fits", () => {
  for (const from of sizes) {
    const before = petLayout(from, true);
    for (const percent of sizes) {
      const room = roomLayout(from, percent);
      // The window moves by as much as the feet move inside it.
      const moved = { x: room.feet.x - before.feet.x, y: room.feet.y - before.feet.y };
      assert.ok(Math.abs(room.menuLeft - moved.x - before.menuLeft) + Math.abs(room.menuTop - moved.y - before.menuTop) < 0.001);
      assert.deepEqual(room.window, roomLayout(from, 50).window, "the window does not change on the way");
      assert.ok(room.left >= 0 && room.top >= 0);
      assert.ok(Math.abs(room.left + 0.72 * percent - room.feet.x) < 0.001);
    }
    const same = roomLayout(from, from);
    assert.ok(Math.abs(same.left - (same.feet.x - before.feet.x) - before.left) < 0.001, "no jump when the slider is taken");
  }
});

test("the slider moves in steps and stops at its ends, by mouse and by keys", () => {
  assert.deepEqual([toStep(101), toStep(103), toStep(-40), toStep(999)], [100, 105, 50, 200]);
  assert.equal(sizeForKey("ArrowRight", 100), 105);
  assert.equal(sizeForKey("ArrowLeft", 50), 50);
  assert.deepEqual([sizeForKey("Home", 100), sizeForKey("End", 100), sizeForKey("a", 100)], [50, 200, null]);
});

test("the app accepts the slider's sizes", () => {
  const rust = fs.readFileSync(new URL("../src-tauri/src/windows.rs", import.meta.url), "utf8");
  assert.match(rust, new RegExp(`SIZES: RangeInclusive<u32> = ${PET_SIZE.min}\\.\\.=${PET_SIZE.max};`));
});
