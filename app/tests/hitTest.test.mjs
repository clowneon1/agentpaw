// Run: node --test app/tests/hitTest.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { UNTURNED, combine, solidAt, toSprite } from "../src/hitTest.ts";

const near = (p, x, y) => assert.ok(Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9, JSON.stringify(p));
const centre = { x: 100, y: 100 };

test("only drawn pixels are solid, and never outside the frame", () => {
  const alpha = [0, 255, 31, 32];
  assert.deepEqual([[0, 0], [1.9, 0], [0, 1], [1, 1]].map(([x, y]) => solidAt(alpha, 2, 2, { x, y })), [false, true, false, true]);
  for (const p of [{ x: -0.1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 2 }]) assert.equal(solidAt([255, 255, 255, 255], 2, 2, p), false);
});

test("a window point maps to the sprite, also when it is mirrored, scaled or turned", () => {
  near(toSprite({ x: 90, y: 95 }, centre, UNTURNED, 40, 60), 10, 25);
  near(toSprite({ x: 90, y: 95 }, centre, { a: -1, b: 0, c: 0, d: 1 }, 40, 60), 30, 25);
  near(toSprite({ x: 90, y: 100 }, centre, { a: 2, b: 0, c: 0, d: 2 }, 40, 60), 15, 30);
  near(toSprite({ x: 100, y: 110 }, centre, { a: 0, b: 1, c: -1, d: 0 }, 40, 60), 30, 30); // a quarter turn
  assert.equal(toSprite(centre, centre, { a: 0, b: 0, c: 0, d: 1 }, 40, 60), null);
});

test("transforms combine outside in, like nested elements", () => {
  const quarter = { a: 0, b: 1, c: -1, d: 0 };
  assert.deepEqual(combine(quarter, { a: 2, b: 0, c: 0, d: 3 }), { a: 0, b: 2, c: -3, d: 0 });
  assert.deepEqual(combine(UNTURNED, quarter), quarter);
});
