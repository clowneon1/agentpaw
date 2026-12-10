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

test("arguments take whole pages or two halves per page", async () => {
  const { parseArgs } = await import("./fit-sheet.mjs");
  assert.deepEqual(parseArgs(["a.png", "out.png"]), { output: "out.png", pages: [["a.png"]] });
  assert.deepEqual(parseArgs(["a.png", "out.png", "b.png"]), { output: "out.png", pages: [["a.png"], ["b.png"]] });
  assert.deepEqual(parseArgs(["--halves", "out.png", "al.png", "ar.png"]), { output: "out.png", pages: [["al.png", "ar.png"]] });
  assert.deepEqual(parseArgs(["--halves", "out.png", "al.png", "ar.png", "bl.png", "br.png"]), {
    output: "out.png",
    pages: [["al.png", "ar.png"], ["bl.png", "br.png"]],
  });
  assert.equal(parseArgs(["--halves", "out.png", "al.png"]), null, "a page needs both halves");
  assert.equal(parseArgs(["--halves", "out.png", "al.png", "ar.png", "bl.png"]), null);
  assert.equal(parseArgs(["a.png"]), null);
});
