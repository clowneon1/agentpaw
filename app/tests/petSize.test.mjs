// Run: node --test app/tests/petSize.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PET_SIZES, petLayout } from "../src/petSize.ts";

test("medium is the window as it always was", () => {
  assert.deepEqual(petLayout(100), { window: { w: 256, h: 256 }, left: 56, middle: 128, menuLeft: 212, menuWindow: { w: 400, h: 300 } });
});

test("at every size the pet, its bubble and the menu fit in the window", () => {
  for (const { percent } of PET_SIZES) {
    const at = petLayout(percent);
    const width = 1.44 * percent;
    assert.ok(at.window.w >= 256, "room for the bubble");
    assert.ok(at.left >= 0 && at.left + width <= at.window.w);
    assert.equal(at.left + width / 2, at.middle, "the bubble is over the pet");
    assert.ok(at.menuLeft >= at.left + width && at.menuLeft + 184 <= at.menuWindow.w);
    assert.ok(at.menuWindow.w >= at.window.w && at.menuWindow.h >= at.window.h);
  }
});

test("the app accepts the same sizes", () => {
  const rust = fs.readFileSync(new URL("../src-tauri/src/windows.rs", import.meta.url), "utf8");
  const list = rust.match(/SIZES: \[u32; \d+\] = \[([^\]]+)\]/)[1].split(",").map(Number);
  assert.deepEqual(list, PET_SIZES.map((s) => s.percent));
});
