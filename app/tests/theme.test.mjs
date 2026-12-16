// Run: node --test app/tests/theme.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { THEME_OPTIONS, resolveTheme, themePref } from "../src/theme.ts";

test("the dropdown offers system default, light and dark, in that order", () => {
  assert.deepEqual(
    THEME_OPTIONS.map(([id]) => id),
    ["system", "light", "dark"],
  );
  assert.equal(THEME_OPTIONS[0][1], "System default");
});

test("unknown or missing saved values follow the system", () => {
  assert.equal(themePref("light"), "light");
  assert.equal(themePref("dark"), "dark");
  assert.equal(themePref("system"), "system");
  assert.equal(themePref(undefined), "system");
  assert.equal(themePref(null), "system");
  assert.equal(themePref("blue"), "system");
});

test("system follows the system; light and dark ignore it", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});
