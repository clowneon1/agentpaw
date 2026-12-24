import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { ACTIONS } from "../../app/src/actions.ts";
import { SHEET_H, SHEET_W } from "./maple.mjs";
import { framesOf, softPage } from "./soft.mjs";
import { IDS, movesOf } from "./soft/moves.mjs";

const MOODS = ["happy", "closed", "tight", "half", "open", "wide", "keen", "sad", "wink"];
const MOUTHS = ["open", "big", "o", "yawn", "wob", "flat", "sad", "smirk"];

test("there are ten crayon avatars", () => assert.equal(new Set(IDS).size, 10));

for (const id of IDS) {
  const moves = movesOf(id);

  test(`${id} has 8 clean poses for every action`, () => {
    assert.deepEqual(Object.keys(moves).sort(), ACTIONS.map((a) => a.id).sort());
    for (const [action, list] of Object.entries(moves)) {
      assert.equal(list.length, 8, action);
      list.forEach((p, i) => {
        assert.doesNotMatch(JSON.stringify(p), /null/, `${action} ${i}`); // NaN becomes null
        if (p.mood) assert.ok(MOODS.includes(p.mood), `${action} ${i}: ${p.mood}`);
        if (p.mouth) assert.ok(MOUTHS.includes(p.mouth), `${action} ${i}: ${p.mouth}`);
      });
    }
  });

  test(`${id} never holds the same pose for two frames`, () => {
    for (const [action, list] of Object.entries(moves)) list.forEach((p, i) => assert.notDeepEqual(p, list[(i + 7) % 8], `${action} ${i}`));
  });

  test(`${id} shows its own broken pose on an error only`, () => {
    for (const [action, list] of Object.entries(moves)) assert.ok(list.every((p) => Boolean(p.broke) === (action === "error")), action);
  });

  test(`${id} fills the sheet and its page is valid`, () => {
    const spots = framesOf(id).map(([x, y]) => `${x},${y}`);
    assert.equal(new Set(spots).size, 36 * 8);
    assert.ok(framesOf(id).every(([x, y]) => x >= 0 && y >= 0 && x + 192 <= SHEET_W && y + 208 <= SHEET_H));
    const page = softPage(id);
    assert.ok(page.includes(`["${id}",`));
    new vm.Script(page.slice(page.indexOf("<script>") + 8, page.indexOf("</script>")));
  });
}

test("those who look left are turned round to walk right", () => {
  for (const id of IDS) assert.equal(movesOf(id).walk.every((p) => p.flip === -1), ["puddle", "berry", "blub", "nimbus"].includes(id), id);
});
