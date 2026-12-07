// Run: node --test app/tests/petStates.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ANIMS, SUMMARY, ALERT_STATES } from "../src/petStates.ts";

const STATES = ["sleep", "idle", "success", "think", "work", "wait", "error"];
const COLS = 8;
const ROWS = 9;

test("every bridge state has an animation", () => {
  for (const s of STATES) {
    assert.ok(ANIMS[s], `missing animation for ${s}`);
  }
});

test("animations stay inside the 8x9 sheet", () => {
  for (const s of STATES) {
    const a = ANIMS[s];
    assert.ok(Number.isInteger(a.row) && a.row >= 0 && a.row < ROWS, `${s} row ${a.row}`);
    assert.ok(a.start >= 0 && a.start < COLS, `${s} start ${a.start}`);
    assert.ok(a.frames >= 1 && a.start + a.frames <= COLS, `${s} frames ${a.frames} from ${a.start}`);
    assert.ok(a.fps > 0, `${s} fps`);
  }
});

test("wait and error are the alert states, and have summaries", () => {
  assert.deepEqual(ALERT_STATES, ["wait", "error"]);
  assert.equal(SUMMARY.wait, "Action required: check Claude Code");
  assert.ok(SUMMARY.success);
});

test("no summary text reads like a yes/no prompt", () => {
  for (const text of Object.values(SUMMARY)) {
    assert.ok(!/\b(yes|no|approve|deny|allow)\b/i.test(text), `unexpected prompt text: ${text}`);
  }
});
