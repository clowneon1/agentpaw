// Run: node --test app/tests/themeColours.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const css = fs.readFileSync(new URL("../src/theme.css", import.meta.url), "utf8");
const tokens = (theme) => {
  const block = css.slice(css.indexOf(`:root[data-theme="${theme}"] {`)).split("}")[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};
const themes = { light: tokens("light"), dark: tokens("dark") };
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("both themes set the same colours", () => {
  assert.deepEqual(Object.keys(themes.dark).sort(), Object.keys(themes.light).sort());
});

test("the light theme uses the website's colours", () => {
  const website = {
    "on-surface": "#1b2036",
    "on-surface-muted": "#555c78",
    outline: "#d9dbe8",
    primary: "#1b2036",
    "primary-soft": "#d7d0ff",
    "success-soft": "#a6dd9a",
    "error-soft": "#ff9f8a",
    "waiting-soft": "#ffcd57",
  };
  for (const [name, colour] of Object.entries(website)) assert.equal(themes.light[name], colour, name);
});

test("dark backgrounds are neutral, not navy", () => {
  for (const name of ["surface", "surface-raised", "outline"]) {
    const rgb = [1, 3, 5].map((i) => parseInt(themes.dark[name].slice(i, i + 2), 16));
    assert.ok(Math.max(...rgb) - Math.min(...rgb) <= 12, `${name} is tinted`);
  }
});

test("text is readable in both themes", () => {
  const pairs = [
    ["on-surface", "surface"], ["on-surface", "surface-raised"], ["on-surface-muted", "surface"], ["on-surface-muted", "surface-raised"],
    ["on-primary", "primary"], ["on-primary", "primary-hover"], ["on-primary-soft", "primary-soft"], ["on-success-soft", "success-soft"],
    ["on-error-soft", "error-soft"], ["on-waiting-soft", "waiting-soft"], ["success", "surface-raised"], ["error", "surface-raised"],
  ];
  for (const [theme, t] of Object.entries(themes)) {
    for (const [text, ground] of pairs) {
      const c = contrast(t[text], t[ground]);
      assert.ok(c >= 4.5, `${theme}: ${text} on ${ground} is ${c.toFixed(2)}`);
    }
  }
});

test("empty checkboxes and radio buttons can be seen", () => {
  const rule = css.slice(css.indexOf('.ui input[type="checkbox"],')).split("}")[0];
  assert.match(rule, /border: 1px solid var\(--on-surface-muted\)/);
  for (const [theme, t] of Object.entries(themes)) assert.ok(contrast(t["on-surface-muted"], t["surface-raised"]) >= 3, theme);
});
