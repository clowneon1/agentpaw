// Run: node --test app/tests/sounds.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { SOUNDS, allowed, gainFor, momentSound, stateSound } from "../src/sounds.ts";
import { DEFAULT_SETTINGS } from "../src/settingsModel.ts";

const on = { ...DEFAULT_SETTINGS.sound, enabled: true };

test("sound is off until it is turned on, then each group can be turned off", () => {
  for (const id of Object.keys(SOUNDS)) {
    assert.equal(allowed(id, DEFAULT_SETTINGS.sound), false, id);
    assert.equal(allowed(id, on), true, id);
    assert.equal(allowed(id, { ...on, [SOUNDS[id].group]: false }), false, id);
    assert.equal(allowed(id, { ...on, volume: 0 }), false, id);
  }
});

test("only states that matter to you make a sound, and repeated errors don't", () => {
  assert.equal(stateSound("wait", false), "needs-you");
  assert.equal(stateSound("success", false), "finished");
  assert.equal(stateSound("error", false), "error");
  assert.equal(stateSound("error", true), null);
  for (const quiet of ["idle", "think", "work", "sleep"]) assert.equal(stateSound(quiet, false), null, quiet);
});

test("touch makes a sound; what the pet does by itself is silent", () => {
  for (const id of ["petted", "tickled", "picked-up", "landing", "hatched"]) assert.ok(momentSound(id), id);
  for (const id of ["scratch", "sneeze", "fall-asleep", "start-work", "notice", "oops", "comfort"]) assert.equal(momentSound(id), null, id);
});

test("every sound is short and never harsh, and volume stays in range", () => {
  for (const [id, { notes }] of Object.entries(SOUNDS))
    for (const n of notes) {
      assert.ok(n.at + n.secs <= 0.8, `${id} is too long`);
      assert.ok(n.loud <= 0.8 && n.hz >= 150 && n.hz <= 1400, id);
    }
  assert.equal(gainFor(0), 0);
  assert.equal(gainFor(500), gainFor(100));
  assert.ok(gainFor(50) < gainFor(100) && gainFor(100) <= 0.5);
});
