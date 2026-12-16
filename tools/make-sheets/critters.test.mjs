// Run: node --test tools/make-sheets/critters.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART } from "./critter-poses.mjs";
import { ART as MAPLE } from "./maple-poses.mjs";
import { CRITTERS, critterSheet } from "./critters.mjs";

const HELD = ["picked-up", "landing"];
const LOOPS = ["idle", "sleep", "think", "work", "walk", "picked-up", "daydream"];

test("Slime and Clad have 8 frames for every action, and no action they don't need", () => {
  assert.deepEqual(Object.keys(ART).sort(), ACTIONS.map((a) => a.id).sort());
  for (const [id, frames] of Object.entries(ART)) assert.equal(frames.length, 8, id);
});

for (const name of Object.keys(CRITTERS)) {
  // Clip paths are numbered, so leave their names out when comparing pictures.
  const draw = (f, i) => CRITTERS[name].draw(f, i).replace(/(jelly|coral)\d+/g, "$1");

  test(`${name}: every pose draws`, () => {
    const svg = critterSheet(name);
    assert.equal(svg.match(/<svg x=/g).length, 36 * 8);
    assert.doesNotMatch(svg, /undefined|NaN/);
  });

  test(`${name}: no frame looks like the one before it`, () => {
    for (const [id, frames] of Object.entries(ART))
      for (let i = 1; i < 8; i++) assert.notEqual(draw(frames[i], i), draw(frames[i - 1], i - 1), `${id} frame ${i + 1}`);
  });
}

test("calm loops move gently, also from the last frame back to the first", () => {
  for (const id of LOOPS)
    ART[id].forEach((f, i) => {
      const next = ART[id][(i + 1) % 8];
      const step = (key, rest = 0) => Math.abs((next[key] ?? rest) - (f[key] ?? rest));
      assert.ok(step("sq", 1) <= 0.07, `${id} frame ${i + 1}: height`);
      assert.ok(step("up") <= 5, `${id} frame ${i + 1}: hop`);
      assert.ok(step("lean") <= 5 && step("swing") <= 5, `${id} frame ${i + 1}: tilt`);
    });
});

test("being held and put down stay subtle: at most one blink, and small movements", () => {
  for (const art of [ART, MAPLE])
    for (const id of HELD) {
      assert.ok(art[id].filter((f) => f.eyes).length <= 1, `${id}: the face keeps changing`);
      for (const f of art[id]) {
        assert.ok(Math.abs((f.sq ?? 1) - 1) <= 0.08 && Math.abs(f.lean ?? 0) <= 3 && Math.abs(f.swing ?? 0) <= 3, `${id}: too much movement`);
      }
    }
});
