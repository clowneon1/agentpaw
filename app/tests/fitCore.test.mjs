// Run: node --test app/tests/fitCore.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  backgroundMask,
  borderColour,
  isChroma,
  components,
  poses,
  rowsOf,
  layout,
  NEEDED,
  fitPage,
  isFittedPage,
  stackPages,
  pageOf,
  joinHalves,
  FW,
  FH,
} from "../src/fitCore.ts";

/** A grey picture with outlined boxes ("poses"), each filled with lavender. */
function picture(width, height, boxes, extra = () => {}) {
  const rgba = new Uint8ClampedArray(width * height * 4);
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


test("a green page is keyed out everywhere, even between the legs, and edges lose the green tint", () => {
  const img = picture(200, 200, [{ x0: 40, y0: 40, x1: 160, y1: 160 }], (set) => {
    for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) if (x < 40 || x > 160 || y < 40 || y > 160) set(x, y, [10, 230, 40]);
    for (let y = 80; y < 120; y++) for (let x = 80; x < 120; x++) set(x, y, [20, 220, 50]); // green gap inside the pose
    set(41, 100, [120, 200, 110]); // a green-tinted edge pixel (part of the outline)
  });
  assert.deepEqual(borderColour(img), [10, 230, 40]);
  assert.ok(isChroma(borderColour(img)));
  const bg = backgroundMask(img);
  assert.equal(bg[5 * 200 + 5], 1, "page is background");
  assert.equal(bg[100 * 200 + 100], 1, "the enclosed green gap goes too");
  assert.equal(bg[60 * 200 + 60], 0, "lavender inside the pose stays");
  const o = (100 * 200 + 41) * 4;
  assert.equal(bg[100 * 200 + 41], 0);
  assert.ok(img.rgba[o + 1] <= Math.max(img.rgba[o], img.rgba[o + 2]), "no green fringe on the edge");
});

test("a grey page is not treated as a chroma key", () => {
  const img = picture(100, 100, [{ x0: 20, y0: 20, x1: 80, y1: 80 }]);
  assert.equal(isChroma(borderColour(img)), false);
});

test("8 poses or fewer per row: 8 columns, action rows filled to 8", () => {
  const p = (i) => ({ id: i, x0: i * 100, x1: i * 100 + 80, y0: 0, y1: 100 });
  const rows = Array.from({ length: 9 }, () => [p(0), p(1), p(2)]);
  const { cols, cells } = layout(rows, 1000);
  assert.equal(cols, 8);
  assert.equal(cells[0].length, 8);
  assert.deepEqual(cells[0].map((q) => q.id), [0, 1, 2, 0, 1, 2, 0, 1]);
  assert.equal(cells[8].length, 3, "free rows keep what they have");
});

test("16 poses in a row: 16 columns, each half filled by where its poses stand", () => {
  const p = (i) => ({ id: i, x0: i * 100, x1: i * 100 + 80, y0: 0, y1: 100 });
  const full = Array.from({ length: 16 }, (_, i) => p(i));
  const missingRight = full.filter((q) => q.id !== 14); // a pale pose was not found
  const onlyLeft = full.slice(0, 5);
  const { cols, cells } = layout([full, missingRight, onlyLeft], 1600);
  assert.equal(cols, 16);
  assert.deepEqual(cells[0].map((q) => q.id), full.map((q) => q.id));
  assert.deepEqual(cells[1].slice(0, 8).map((q) => q.id), [0, 1, 2, 3, 4, 5, 6, 7], "the left half is not shifted");
  assert.deepEqual(cells[1].slice(8).map((q) => q.id), [8, 9, 10, 11, 12, 13, 15, 8], "the right half is filled from its start");
  assert.deepEqual(cells[2].slice(0, 8).map((q) => q.id), [0, 1, 2, 3, 4, 0, 1, 2]);
  assert.ok(cells[2].slice(8).every((q) => q === undefined), "an empty half stays empty");
});

test("more than 8 poses in one half is refused", () => {
  const p = (i) => ({ id: i, x0: i * 50, x1: i * 50 + 40, y0: 0, y1: 100 });
  const crowded = Array.from({ length: 12 }, (_, i) => p(i)); // all in the left half of 1600 px
  assert.throws(() => layout([crowded], 1600), /more than 8 poses/);
});

test("classic action rows 0-6 are filled to 8 frames; rows 7-8 are left alone", () => {
  assert.deepEqual(Object.keys(NEEDED).map(Number), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(Object.values(NEEDED).every((n) => n === 8));
});

/** A green page with `perRow[r]` outlined poses in each row, each 80 x 100 px. */
function greenPage(perRow, width = 1600) {
  const rowH = 140;
  const boxes = [];
  perRow.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const x0 = 10 + i * (width / 16);
      boxes.push({ x0, y0: 20 + r * rowH, x1: x0 + 80, y1: 20 + r * rowH + 100 });
    }
  });
  return picture(width, perRow.length * rowH + 20, boxes, (set) => {
    for (let y = 0; y < perRow.length * rowH + 20; y++)
      for (let x = 0; x < width; x++) {
        const inBox = boxes.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
        if (!inBox) set(x, y, [0, 255, 0]);
      }
  });
}

test("a green 9 x 16 page fits into 16 columns of 192 x 208 frames", () => {
  const result = fitPage(greenPage(Array(9).fill(16)));
  assert.deepEqual(result.problems, []);
  assert.equal(result.cols, 16);
  assert.deepEqual(result.found, Array(9).fill(16));
  assert.equal(result.sheet.width, 16 * FW);
  assert.equal(result.sheet.height, 9 * FH);
  assert.equal(result.sheet.rgba[3], 0, "the corner is transparent");
});

test("a page with the wrong number of rows, or too many poses, says what is wrong", () => {
  assert.match(fitPage(greenPage(Array(8).fill(16))).problems[0], /Found 8 rows of poses; a page needs exactly 9/);
  const crowded = greenPage(Array(9).fill(16));
  assert.equal(fitPage(crowded).sheet !== null, true);
  const missing = fitPage(greenPage([16, 16, 16, 16, 16, 16, 16, 15, 16]));
  assert.equal(missing.sheet !== null, true);
  assert.match(missing.notes.join(" "), /row 8: 15 of 16 poses found/);
  const empty = picture(100, 100, [], (set) => {
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) set(x, y, [0, 255, 0]);
  });
  assert.match(fitPage(empty).problems[0], /No poses found/);
});

test("an exact sheet is used as it is; pages stack into one character sheet and split again", () => {
  const a = { width: 16 * FW, height: 9 * FH, rgba: new Uint8ClampedArray(16 * FW * 9 * FH * 4) };
  a.rgba[(10 * a.width + 10) * 4 + 3] = 255; // one visible pixel near the top
  assert.equal(isFittedPage(a), true);
  assert.equal(fitPage(a).sheet, a);
  const classic = { width: 8 * FW, height: 9 * FH, rgba: new Uint8ClampedArray(8 * FW * 9 * FH * 4) };
  classic.rgba[3] = 0;
  const both = stackPages(a, classic);
  assert.deepEqual([both.width, both.height], [16 * FW, 18 * FH]);
  assert.equal(stackPages(classic, null).width, 8 * FW);
  assert.equal(stackPages(classic, a).width, 16 * FW, "a classic page goes in the left half of a wide sheet");
  assert.deepEqual(pageOf(both, 0).rgba, a.rgba);
  assert.equal(pageOf(both, 1).height, 9 * FH);
  assert.equal(pageOf(a, 1), null, "one page only");
});

test("two fitted halves join into one 16-column page", () => {
  const half = (value) => {
    const width = FW * 8, height = FH * 9;
    const rgba = new Uint8ClampedArray(width * height * 4).fill(value);
    return { width, height, rgba };
  };
  const page = joinHalves(half(10), half(200));
  assert.equal(page.width, FW * 16);
  assert.equal(page.height, FH * 9);
  const at = (x, y) => page.rgba[(y * page.width + x) * 4];
  assert.equal(at(0, 0), 10);
  assert.equal(at(FW * 8 - 1, FH * 9 - 1), 10);
  assert.equal(at(FW * 8, 0), 200);
  assert.equal(at(FW * 16 - 1, FH * 9 - 1), 200);
});
