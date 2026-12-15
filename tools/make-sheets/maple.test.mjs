// Run: node --test tools/make-sheets/maple.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART } from "./maple-poses.mjs";
import { sheetSvg } from "./maple.mjs";

test("Maple has 8 frames for every action, and no action she doesn't need", () => {
  assert.deepEqual(Object.keys(ART).sort(), ACTIONS.map((a) => a.id).sort());
  for (const [id, frames] of Object.entries(ART)) assert.equal(frames.length, 8, id);
});

test("no frame repeats the one before it", () => {
  for (const [id, frames] of Object.entries(ART))
    for (let i = 1; i < 8; i++) assert.notDeepEqual(frames[i], frames[i - 1], `${id} frame ${i + 1}`);
});

test("every pose draws: no unknown paw place, face or number", () => {
  const svg = sheetSvg(ACTIONS);
  assert.equal(svg.match(/<svg x=/g).length, 36 * 8);
  assert.doesNotMatch(svg, /undefined|NaN/);
});
