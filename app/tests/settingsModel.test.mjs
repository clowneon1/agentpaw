// Run: node --test app/tests/settingsModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  avatarPicked,
  DEFAULT_SETTINGS,
  LIMITS,
  TABS,
  clampPose,
  clampTo,
  firstProblem,
  footerStatus,
  outOfRange,
  poseShown,
} from "../src/settingsModel.ts";
import { ANIMS } from "../src/petStates.ts";

test("General comes just before About", () => {
  assert.deepEqual(TABS.map(([id]) => id), ["pet", "poses", "timings", "sounds", "hooks", "general", "about"]);
});

test("theme, startup and the most project pets are on the General tab only", () => {
  const source = fs.readFileSync(new URL("../src/Settings.tsx", import.meta.url), "utf8");
  const part = (name) => source.slice(source.indexOf(`function ${name}(`)).split(/\n}\r?\n/)[0];
  for (const control of ['id="theme"', "<StartWithWindows />", 'id="max-pets"']) {
    assert.ok(part("GeneralTab").includes(control), `${control} is not on General`);
    assert.equal(source.split(control).length, 2, `${control} is there more than once`);
  }
});

test("defaults match the bridge defaults", () => {
  assert.deepEqual(DEFAULT_SETTINGS.timings, { idleSleepSecs: 180, shortStateSecs: 4, silentWorkSecs: 600, hideAfterSecs: 300 });
  assert.equal(DEFAULT_SETTINGS.ui.nudgeAfterSecs, 120);
  assert.equal(DEFAULT_SETTINGS.ui.nudgeCooldownSecs, 600);
  assert.equal(DEFAULT_SETTINGS.avatar, "bundled");
  assert.deepEqual(DEFAULT_SETTINGS.poses, {});
  assert.equal(DEFAULT_SETTINGS.theme, "system");
  assert.equal(firstProblem(DEFAULT_SETTINGS), null);
});

test("typed numbers are clamped to their range and rounded", () => {
  assert.equal(clampTo("idleSleepSecs", 5), 10);
  assert.equal(clampTo("idleSleepSecs", 999999), 86400);
  assert.equal(clampTo("rapidClickCount", 4.6), 5);
  assert.equal(clampTo("rapidClickCount", Number.NaN), 2);
});

test("a pose is pulled back onto the largest grid (16 x 18)", () => {
  assert.deepEqual(clampPose({ row: 12, start: 9, frames: 3, fps: 4 }), { row: 12, start: 9, frames: 3, fps: 4 });
  assert.deepEqual(clampPose({ row: 20, start: 17, frames: 3, fps: 4 }), { row: 17, start: 15, frames: 1, fps: 4 });
  assert.deepEqual(clampPose({ row: -1, start: 6, frames: 12, fps: 99 }), { row: 0, start: 6, frames: 10, fps: 12 });
  assert.deepEqual(clampPose({ row: 2, start: 0, frames: 8, fps: 0.1 }), { row: 2, start: 0, frames: 8, fps: 0.5 });
  assert.equal(clampPose({ row: 0, start: 0, frames: 1, fps: Number.NaN }).fps, ANIMS.idle.fps);
});

test("the editor shows the saved pose, or the built-in one for an unsaved state", () => {
  const saved = { work: { row: 1, start: 0, frames: 2, fps: 3 } };
  assert.deepEqual(poseShown(saved, "work"), saved.work);
  assert.deepEqual(poseShown(saved, "idle"), ANIMS.idle);
});

test("short state must be less than the working safety time", () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.timings.shortStateSecs = 60;
  s.timings.silentWorkSecs = 60;
  assert.match(firstProblem(s), /Task finished time must be less/);
});

test("out-of-range values and bad poses are reported", () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.ui.rapidClickCount = 1;
  assert.match(firstProblem(s), /rapidClickCount must be between 2 and 20/);

  const p = structuredClone(DEFAULT_SETTINGS);
  p.poses.idle = { row: 18, start: 0, frames: 1, fps: 4 };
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

test("built-in characters load from their own folder, on the same grid as Mochi", async () => {
  const { BUILTIN_AVATARS, builtinSheet, BUNDLED_SHEET } = await import("../src/sheet.ts");
  assert.equal(BUILTIN_AVATARS.length, 2);
  assert.equal(BUNDLED_SHEET.src, "/pets/mochi/mochi.png");
  assert.deepEqual([BUNDLED_SHEET.cols, BUNDLED_SHEET.rows], [16, 18]);
  for (const a of BUILTIN_AVATARS) {
    const s = builtinSheet(a.id);
    assert.equal(s.src, `/pets/${a.id}/${a.id}.png`);
    assert.equal(s.frameW, BUNDLED_SHEET.frameW);
    assert.deepEqual([s.cols, s.rows], [16, 18]);
  }
  assert.equal(builtinSheet("not-a-character"), null);
});

test("a pet's avatar is its own, else the setting, and unknown until the app has sent both", async () => {
  const { avatarToDraw } = await import("../src/sheet.ts");
  assert.equal(avatarToDraw(undefined, null), null);
  assert.equal(avatarToDraw(undefined, "bundled"), null, "the setting alone could be the wrong character");
  assert.equal(avatarToDraw(null, null), null);
  assert.equal(avatarToDraw("maple", null), "maple");
  assert.equal(avatarToDraw("maple", "bundled"), "maple");
  assert.equal(avatarToDraw(null, "slime"), "slime");
});

test("a pose outside the sheet in use falls back to the built-in pose", async () => {
  const { fitsSheet, poseOnSheet, BUNDLED_SHEET, sheetFor } = await import("../src/sheet.ts");
  const classic = { cols: 8, rows: 9 };
  const wide = { cols: 16, rows: 18 };
  const right = { row: 4, start: 8, frames: 8, fps: 6 };
  assert.equal(fitsSheet(right, wide), true);
  assert.equal(fitsSheet(right, classic), false);
  assert.equal(fitsSheet({ row: 9, start: 0, frames: 8, fps: 4 }, classic), false);
  assert.deepEqual(poseOnSheet(right, ANIMS.wait, classic), ANIMS.wait);
  assert.deepEqual(poseOnSheet(right, ANIMS.wait, wide), right);
  for (const anim of Object.values(ANIMS)) assert.equal(fitsSheet(anim, classic), true, "defaults fit every sheet");
  assert.deepEqual([BUNDLED_SHEET.cols, BUNDLED_SHEET.rows], [16, 18]);
  assert.deepEqual([sheetFor("x", 192, 208, 16, 9).cols, sheetFor("x", 192, 208).cols], [16, 8]);
});

test("the hatch form leaves out a blank name and character", async () => {
  const { hatchRequest } = await import("../src/settingsModel.ts");
  assert.deepEqual(hatchRequest("D:/x/api", "  ", ""), { project: "D:/x/api", name: null, avatar: null });
  assert.deepEqual(hatchRequest("api", " Pip ", "slime"), { project: "api", name: "Pip", avatar: "slime" });
});

test("outOfRange lists every number outside its range, and nothing for the defaults", () => {
  assert.deepEqual(outOfRange(DEFAULT_SETTINGS), []);
  const bad = {
    ...DEFAULT_SETTINGS,
    timings: { ...DEFAULT_SETTINGS.timings, idleSleepSecs: 5 },
    ui: { ...DEFAULT_SETTINGS.ui, rapidClickCount: 99 },
    maxPetWindows: 0,
  };
  assert.deepEqual(outOfRange(bad), ["idleSleepSecs", "rapidClickCount", "maxPetWindows"]);
  // Not a number is out of range too.
  assert.deepEqual(outOfRange({ ...DEFAULT_SETTINGS, maxPetWindows: Number.NaN }), ["maxPetWindows"]);
});

test("the footer drops Saved at the next edit, and keeps an error", () => {
  const saved = { ok: true, text: "Saved." }, failed = { ok: false, text: "No disk" };
  assert.deepEqual(footerStatus(null, null, false), { ok: null, text: "All changes saved." });
  assert.deepEqual(footerStatus(null, null, true), { ok: null, text: "Unsaved changes." });
  assert.deepEqual(footerStatus(null, saved, false), saved);
  assert.deepEqual(footerStatus(null, saved, true), { ok: null, text: "Unsaved changes." });
  assert.deepEqual(footerStatus(null, failed, true), failed);
  assert.deepEqual(footerStatus("Fix it", saved, true), { ok: false, text: "Fix it" });
});

test("Same as above gives the character shown above, saved or not", () => {
  assert.equal(avatarPicked("", "slime", "bundled"), "slime");
  assert.equal(avatarPicked("", "slime", "slime"), "", "follows the setting");
  assert.equal(avatarPicked("clad", "slime", "bundled"), "clad");
});

test("command descriptions are off by default", async () => {
  const { DEFAULT_SETTINGS } = await import("../src/settingsModel.ts");
  assert.equal(DEFAULT_SETTINGS.showCommandDescriptions, false);
});
