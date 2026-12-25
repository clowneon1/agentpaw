// Run: node --test app/tests/theme.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { THEME_OPTIONS, resolveTheme, themePref } from "../src/theme.ts";

test("the dropdown offers system default, light and the six dark themes, in that order", () => {
  assert.deepEqual(
    THEME_OPTIONS.map(([id]) => id),
    ["system", "light", "dark", "navy", "charcoal", "plum", "cocoa", "pine"],
  );
  assert.equal(THEME_OPTIONS[2][1], "Midnight");
  assert.equal(THEME_OPTIONS[0][1], "System default");
});

test("unknown or missing saved values follow the system", () => {
  assert.equal(themePref("light"), "light");
  assert.equal(themePref("dark"), "dark");
  assert.equal(themePref("system"), "system");
  assert.equal(themePref("plum"), "plum");
  assert.equal(themePref(undefined), "system");
  assert.equal(themePref(null), "system");
  assert.equal(themePref("blue"), "system");
});

test("system follows the system; light and dark ignore it", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("pine", false), "pine");
});

test("the app accepts the same themes the dropdown offers", () => {
  const rust = fs.readFileSync(new URL("../src-tauri/src/settings.rs", import.meta.url), "utf8");
  const list = rust.match(/THEMES: \[&str; \d+\] = \[([^\]]+)\]/)[1];
  assert.deepEqual([...list.matchAll(/"(\w+)"/g)].map((m) => m[1]), THEME_OPTIONS.map(([id]) => id));
});
