// Run: node --test app/tests/settingsModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  LIMITS,
  clampPose,
  clampTo,
  firstProblem,
  poseShown,
} from "../src/settingsModel.ts";
import { ANIMS } from "../src/petStates.ts";

test("defaults match the bridge defaults", () => {
  assert.deepEqual(DEFAULT_SETTINGS.timings, { idleSleepSecs: 180, shortStateSecs: 4, stuckStateSecs: 30, hideAfterSecs: 300 });
  assert.equal(DEFAULT_SETTINGS.ui.nudgeAfterSecs, 120);
  assert.equal(DEFAULT_SETTINGS.ui.nudgeCooldownSecs, 600);
  assert.equal(DEFAULT_SETTINGS.avatar, "bundled");
  assert.deepEqual(DEFAULT_SETTINGS.poses, {});
  assert.equal(firstProblem(DEFAULT_SETTINGS), null);
});

test("typed numbers are clamped to their range and rounded", () => {
  assert.equal(clampTo("idleSleepSecs", 5), 10);
  assert.equal(clampTo("idleSleepSecs", 999999), 86400);
  assert.equal(clampTo("rapidClickCount", 4.6), 5);
  assert.equal(clampTo("rapidClickCount", Number.NaN), 2);
});

test("a pose is pulled back onto the 8x9 grid", () => {
  assert.deepEqual(clampPose({ row: 12, start: 9, frames: 3, fps: 4 }), { row: 8, start: 7, frames: 1, fps: 4 });
  assert.deepEqual(clampPose({ row: -1, start: 6, frames: 9, fps: 99 }), { row: 0, start: 6, frames: 2, fps: 12 });
  assert.deepEqual(clampPose({ row: 2, start: 0, frames: 8, fps: 0.1 }), { row: 2, start: 0, frames: 8, fps: 0.5 });
  assert.equal(clampPose({ row: 0, start: 0, frames: 1, fps: Number.NaN }).fps, ANIMS.idle.fps);
});

test("the editor shows the saved pose, or the built-in one for an unsaved state", () => {
  const saved = { work: { row: 1, start: 0, frames: 2, fps: 3 } };
  assert.deepEqual(poseShown(saved, "work"), saved.work);
  assert.deepEqual(poseShown(saved, "idle"), ANIMS.idle);
});

test("short state must be less than stuck state", () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.timings.shortStateSecs = 40;
  assert.match(firstProblem(s), /Short state must be less/);
});

test("out-of-range values and bad poses are reported", () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.ui.rapidClickCount = 1;
  assert.match(firstProblem(s), /rapidClickCount must be between 2 and 20/);

  const p = structuredClone(DEFAULT_SETTINGS);
  p.poses.idle = { row: 9, start: 0, frames: 1, fps: 4 };
  assert.match(firstProblem(p), /idle: pose is outside the sheet/);
});

test("limits cover every number the window edits", () => {
  for (const key of Object.keys(LIMITS)) {
    const [min, max] = LIMITS[key];
    assert.ok(min < max, key);
  }
});

test("the most pet windows is 1 to 16, default 8", () => {
  assert.deepEqual(LIMITS.maxPetWindows, [1, 16]);
  assert.equal(DEFAULT_SETTINGS.maxPetWindows, 8);
  assert.match(firstProblem({ ...DEFAULT_SETTINGS, maxPetWindows: 0 }) ?? "", /maxPetWindows/);
  assert.match(firstProblem({ ...DEFAULT_SETTINGS, maxPetWindows: 17 }) ?? "", /maxPetWindows/);
  assert.equal(firstProblem({ ...DEFAULT_SETTINGS, maxPetWindows: 16 }), null);
});

test("built-in characters load from their own folder at the cat's frame size", async () => {
  const { BUILTIN_AVATARS, builtinSheet, BUNDLED_SHEET } = await import("../src/sheet.ts");
  assert.equal(BUILTIN_AVATARS.length, 4);
  for (const a of BUILTIN_AVATARS) {
    const s = builtinSheet(a.id);
    assert.equal(s.src, `/pets/${a.id}/${a.id}.png`);
    assert.equal(s.frameW, BUNDLED_SHEET.frameW);
  }
  assert.equal(builtinSheet("not-a-character"), null);
});
