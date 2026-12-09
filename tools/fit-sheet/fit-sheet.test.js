// Run: node --test tools/fit-sheet/fit-sheet.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { decodePng, encodePng, backgroundMask, components, poses, rowsOf, NEEDED } = require("./fit-sheet.js");

/** A grey picture with outlined boxes ("poses"), each filled with lavender. */
function picture(width, height, boxes, extra = () => {}) {
  const rgba = Buffer.alloc(width * height * 4);
  const set = (x, y, [r, g, b]) => {
    const o = (y * width + x) * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = 255;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) set(x, y, [150 + ((x * 7 + y * 3) % 20), 148, 140]);
  for (const { x0, y0, x1, y1, gap } of boxes) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const edge = x < x0 + 3 || x > x1 - 3 || y < y0 + 3 || y > y1 - 3;
        const inGap = gap && y > y0 + 20 && y < y0 + 26 && x <= x0 + 3;
        set(x, y, edge && !inGap ? [40, 30, 30] : [200, 185, 230]);
      }
    }
  }
  extra(set);
  return { width, height, rgba };
}

test("PNG round trip keeps every pixel", () => {
  const img = picture(40, 30, [{ x0: 5, y0: 5, x1: 30, y1: 25 }]);
  const back = decodePng(encodePng(img.width, img.height, img.rgba));
  assert.equal(back.width, 40);
  assert.equal(back.height, 30);
  assert.deepEqual(back.rgba, img.rgba);
});

test("the grey background goes, the lavender inside stays even through a gap in the outline", () => {
  const img = picture(200, 200, [{ x0: 40, y0: 40, x1: 160, y1: 160, gap: true }]);
  const bg = backgroundMask(img);
  assert.equal(bg[5 * 200 + 5], 1, "corner is background");
  assert.equal(bg[100 * 200 + 100], 0, "the middle of the pose is kept");
  assert.equal(bg[62 * 200 + 44], 0, "lavender next to the gap is kept");
});

test("poses keep outlined shapes and drop a watermark with no outline", () => {
  const img = picture(400, 200, [{ x0: 20, y0: 20, x1: 150, y1: 180 }, { x0: 200, y0: 20, x1: 330, y1: 180 }], (set) => {
    for (let y = 60; y < 140; y++) for (let x = 345; x < 395; x++) set(x, y, [255, 255, 255]); // a white sparkle
  });
  const bg = backgroundMask(img);
  const { shapes } = components(img, bg);
  const found = poses(shapes);
  assert.equal(found.length, 2);
  assert.ok(found.every((p) => p.x1 < 340), "the sparkle is not a pose");
});

test("rows go top to bottom and left to right", () => {
  const p = (x, y) => ({ x0: x, x1: x + 100, y0: y, y1: y + 200 });
  const rows = rowsOf([p(300, 10), p(0, 260), p(0, 0), p(150, 255)]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].map((q) => q.x0), [0, 300]);
  assert.deepEqual(rows[1].map((q) => q.x0), [0, 150]);
});

test("action rows 0-6 are filled to 8 frames; rows 7-8 are left alone", () => {
  assert.deepEqual(Object.keys(NEEDED).map(Number), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(Object.values(NEEDED).every((n) => n === 8));
});
