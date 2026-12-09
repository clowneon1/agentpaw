// Run: node --test app/tests/characterPrompts.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, onSheet, startColumn } from "../src/actions.ts";
import { fixPrompt, pagePrompt, referencePrompt } from "../src/characterPrompts.ts";
import { ANIMS } from "../src/petStates.ts";

test("there are 36 actions, one per half-row, with unique ids", () => {
  assert.equal(ACTIONS.length, 36);
  assert.equal(new Set(ACTIONS.map((a) => a.id)).size, 36);
  assert.equal(new Set(ACTIONS.map((a) => `${a.row}/${a.half}`)).size, 36);
  for (const a of ACTIONS) {
    assert.ok(a.row >= 0 && a.row <= 17, a.id);
    assert.equal(a.page, a.row < 9 ? 0 : 1, a.id);
    assert.ok(a.prompt.length > 20, a.id);
  }
});

test("the core states sit where the app plays them", () => {
  for (const [state, anim] of Object.entries(ANIMS)) {
    const action = ACTIONS.find((a) => a.id === state);
    assert.ok(action, state);
    assert.equal(action.row, anim.row, state);
    assert.equal(startColumn(action), anim.start, state);
  }
});

test("right-half and Page B actions need the wider and taller sheets", () => {
  const right = ACTIONS.find((a) => a.page === 0 && a.half === 1);
  const pageB = ACTIONS.find((a) => a.page === 1 && a.half === 0);
  assert.equal(startColumn(right), 8);
  assert.equal(onSheet(right, { cols: 8, rows: 9 }), false);
  assert.equal(onSheet(right, { cols: 16, rows: 9 }), true);
  assert.equal(onSheet(pageB, { cols: 16, rows: 9 }), false);
  assert.equal(onSheet(pageB, { cols: 16, rows: 18 }), true);
});

test("each page prompt asks for its 18 actions in sheet order", () => {
  for (const page of [0, 1]) {
    const prompt = pagePrompt(page, "a fluffy cream puppy");
    assert.ok(prompt.includes("a fluffy cream puppy"));
    assert.ok(prompt.includes("#00FF00"));
    assert.ok(prompt.includes("Exactly 16 poses in every row"));
    let at = -1;
    for (const a of ACTIONS.filter((x) => x.page === page).sort((x, y) => x.row - y.row || x.half - y.half)) {
      const next = prompt.indexOf(a.prompt);
      assert.ok(next > at, `${a.id} is in order on page ${page}`);
      at = next;
    }
    const other = ACTIONS.find((a) => a.page !== page);
    assert.equal(prompt.includes(other.prompt), false);
  }
  assert.ok(pagePrompt(1, "x").includes("identical to the first sheet"));
});

test("an empty description leaves a placeholder; fix prompts list each problem", () => {
  assert.ok(referencePrompt("  ").includes("[describe your character"));
  const fix = fixPrompt(["row 3 has 7 poses", "row 5 touches"]);
  assert.ok(fix.includes("- row 3 has 7 poses\n- row 5 touches"));
});
