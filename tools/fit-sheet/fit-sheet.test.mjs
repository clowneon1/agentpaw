// Run: node --test tools/fit-sheet/fit-sheet.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { decodePng, encodePng } from "./fit-sheet.mjs";

test("PNG round trip keeps every pixel", () => {
  const width = 40, height = 30;
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 37) % 256;
  const back = decodePng(encodePng(width, height, rgba));
  assert.equal(back.width, 40);
  assert.equal(back.height, 30);
  assert.deepEqual(back.rgba, rgba);
});
