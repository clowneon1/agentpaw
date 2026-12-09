// Run: node --test app/tests/menu.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildMenu, devStateFor, hatchProjectFor, DEV_STATES, MAX_HATCH_ITEMS } from "../src/menu.ts";

const actions = (items) => items.filter((i) => i.kind === "action").map((i) => i.action);

test("release builds show only Settings, never the test actions", () => {
  const items = buildMenu({ devAvailable: false, devActionsShown: true });
  assert.deepEqual(actions(items), ["open-settings"]);
  assert.ok(!items.some((i) => i.kind === "toggle"));
});

test("every build offers Settings first", () => {
  for (const devAvailable of [true, false]) {
    const items = buildMenu({ devAvailable, devActionsShown: false });
    assert.equal(items[1].action, "open-settings");
  }
});

test("dev build shows the toggle when test actions are hidden", () => {
  const items = buildMenu({ devAvailable: true, devActionsShown: false });
  assert.equal(items[0].kind, "header");
  const toggle = items.find((i) => i.kind === "toggle");
  assert.equal(toggle.checked, false);
  assert.equal(toggle.action, "toggle-dev-actions");
  assert.deepEqual(actions(items), ["open-settings"]);
});

test("dev build with test actions shown lists every state and Clear", () => {
  const items = buildMenu({ devAvailable: true, devActionsShown: true });
  const ids = actions(items);
  for (const s of DEV_STATES) {
    assert.ok(ids.includes(`dev:${s}`), `missing dev:${s}`);
  }
  assert.ok(ids.includes("dev:clear"));
  assert.equal(items.find((i) => i.kind === "toggle").checked, true);
});

test("labels have no 'Test:' prefix", () => {
  for (const item of buildMenu({ devAvailable: true, devActionsShown: true })) {
    if ("label" in item) {
      assert.ok(!item.label.startsWith("Test"), `prefix in: ${item.label}`);
    }
  }
});

test("every state action maps back to a bridge state name", () => {
  assert.equal(devStateFor("dev:wait"), "wait");
  assert.equal(devStateFor("dev:clear"), "clear");
  assert.equal(devStateFor("toggle-dev-actions"), null);
});

test("a hatched pet can be released; the main pet cannot", () => {
  const inProject = buildMenu({ devAvailable: false, devActionsShown: false, inProject: true, hatchable: ["x"] });
  assert.deepEqual(actions(inProject), ["open-settings", "release-pet"]);
  const main = buildMenu({ devAvailable: false, devActionsShown: false, inProject: false });
  assert.deepEqual(actions(main), ["open-settings"]);
});

test("the main pet offers to hatch a pet for each active project, up to a limit", () => {
  const main = buildMenu({ devAvailable: false, devActionsShown: false, hatchable: ["api", "web"] });
  assert.deepEqual(actions(main), ["open-settings", "hatch:api", "hatch:web"]);
  assert.equal(main.find((i) => i.action === "hatch:api").label, "Hatch a pet for api");
  const many = buildMenu({ devAvailable: false, devActionsShown: false, hatchable: ["a", "b", "c", "d", "e", "f"] });
  assert.equal(actions(many).filter((a) => a.startsWith("hatch:")).length, MAX_HATCH_ITEMS);
  assert.equal(hatchProjectFor("hatch:my app"), "my app");
  assert.equal(hatchProjectFor("open-settings"), null);
});
