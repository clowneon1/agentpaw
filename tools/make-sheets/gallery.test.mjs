import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIONS } from "../../app/src/actions.ts";
import { AVATARS, artOf, drawOf, gallerySheet } from "./gallery.mjs";

/** Gradients and clips get a new id every time, which is no difference to the eye. */
const plain = (svg) => svg.replace(/ id="[^"]*"/g, "").replace(/url\(#[^)]*\)/g, "");

test("there are ten gallery avatars", () => assert.equal(Object.keys(AVATARS).length, 10));

for (const name of Object.keys(AVATARS)) {
  const art = artOf(name), frames = Object.fromEntries(Object.entries(art).map(([id, list]) => [id, list.map((p, i) => plain(drawOf(name)(p, i)))]));

  test(`${name} has 8 clean frames for every action`, () => {
    assert.deepEqual(Object.keys(frames).sort(), ACTIONS.map((a) => a.id).sort());
    for (const [id, list] of Object.entries(frames)) {
      assert.equal(list.length, 8, id);
      list.forEach((svg, i) => assert.doesNotMatch(svg, /undefined|NaN|null|\[object/, `${id} ${i}`));
    }
  });

  test(`${name} never holds the same picture for two frames`, () => {
    for (const [id, list] of Object.entries(frames)) list.forEach((svg, i) => assert.ok(i === 0 || svg !== list[i - 1], `${id} ${i}`));
  });

  test(`${name} does not react to an error the way it does to a success`, () => frames.error.forEach((svg, i) => assert.notEqual(svg, frames.success[i])));

  test(`${name} fills the sheet`, () => assert.equal(gallerySheet(name).match(/url\(#sticker\)/g).length, 36 * 8));
}
