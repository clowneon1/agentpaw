// Run: node --test app/tests/actionPreview.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { otherActions } from "../src/actionPreview.ts";

test("a full sheet offers every action besides the seven states", () => {
  const ids = otherActions({ cols: 16, rows: 18 }).map((o) => o.action.id);
  assert.equal(ids.length, 36 - 7);
  for (const id of ["picked-up", "petted", "walk", "reading", "love"]) assert.ok(ids.includes(id), id);
  for (const id of ["idle", "work", "error"]) assert.ok(!ids.includes(id), id);
});

test("a smaller sheet offers only what it holds", () => {
  assert.equal(otherActions({ cols: 8, rows: 9 }).every((o) => o.anim.start === 0 && o.anim.row < 9), true);
  assert.ok(!otherActions({ cols: 16, rows: 9 }).some((o) => o.anim.row > 8));
});
