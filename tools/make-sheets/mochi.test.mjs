// Run: node --test tools/make-sheets/mochi.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART, drawMochi, mochiSheet } from "./mochi.mjs";

// Clip paths are numbered, so leave their names out when comparing pictures.
const draw = (f, i) => drawMochi(f, i).replace(/mochi\d+/g, "mochi");

test("Mochi has 8 frames for every action, and all of them draw", () => {
  assert.deepEqual(Object.keys(ART).sort(), ACTIONS.map((a) => a.id).sort());
  const svg = mochiSheet();
  assert.equal(svg.match(/<svg x=/g).length, 36 * 8);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test("no frame looks like the one before it", () => {
  for (const [id, frames] of Object.entries(ART))
    for (let i = 1; i < 8; i++) assert.notEqual(draw(frames[i], i), draw(frames[i - 1], i - 1), `${id} frame ${i + 1}`);
});

test("in the loops the tail swings gently, also from the last frame back to the first", () => {
  for (const id of ["think", "error", "walk", "worried", "proud", "talk", "start-work"])
    ART[id].forEach((f, i) => assert.ok(Math.abs(ART[id][(i + 1) % 8].wag - f.wag) <= 15, `${id} frame ${i + 1}`));
});

// The app shows its own speech bubble above the pet; bubbles in the art would point another way.
test("thinking draws no bubbles beside the head", () => {
  const circles = (f) => draw(f, 0).match(/<(ellipse|circle)[^>]*>/g).length;
  for (const f of ART.think) assert.equal(circles(f), circles({ ...ART.idle[0], eyes: f.eyes, mouth: f.mouth, brow: f.brow }));
});
