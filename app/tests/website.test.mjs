// The public page in website/: its links and pictures exist, its moves match the app's, and it is
// only ever deployed by hand.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ACTIONS as APP } from "../src/actions.ts";
import { ACTIONS, LARGE, SESSION, startOf, stepAt } from "../../website/app.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const site = path.join(root, "website");
const read = (f) => fs.readFileSync(path.join(site, f), "utf8");
const PAGES = ["index.html", "faq.html"];

test("every local link, picture and font on the site exists", () => {
  for (const page of [...PAGES, "styles.css"]) {
    const refs = [...read(page).matchAll(/(?:href|src)="([^"]+)"|url\("([^"]+)"\)/g)].map((m) => m[1] ?? m[2]);
    assert.ok(refs.length > 0, page);
    for (const ref of refs.filter((r) => !/^https:/.test(r))) {
      const [file, id] = ref.split("#");
      assert.ok(!file.startsWith("/"), `${page}: ${ref} breaks under /agentpaw/`);
      assert.ok(fs.existsSync(path.join(site, file || page)), `${page}: ${ref}`);
      if (id) assert.ok(read(file || page).includes(`id="${id}"`), `${page}: no #${id}`);
    }
  }
  assert.ok(fs.existsSync(path.join(site, read("index.html").match(/agentpaw\/(assets\/[^"]+)"/)[1])));
});

test("the viewer has the app's 36 moves, in the same cells", () => {
  assert.deepEqual(ACTIONS.map(([id, label, row, half]) => ({ id, label, row, half })), APP.map(({ id, label, row, half }) => ({ id, label, row, half })));
});

test("the hero's session loops through its steps", () => {
  SESSION.forEach((s, i) => {
    assert.ok(LARGE.includes(s.move), s.move);
    assert.deepEqual(stepAt(startOf(i)), { i, into: 0 });
  });
  assert.equal(stepAt(startOf(SESSION.length)).i, 0);
});

test("both pages can switch theme, and set a saved one before they are drawn", () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<button[^>]*id="theme"/, page);
    assert.ok(html.indexOf('<script src="theme.js">') > 0 && html.indexOf("theme.js") < html.indexOf("styles.css"), page);
  }
  const css = read("styles.css");
  for (const name of ["ground", "ink", "quiet", "line", "raised", "green", "desk"]) assert.match(css, new RegExp(`--${name}: light-dark\\(`), name);
  for (const theme of ["light", "dark"]) assert.ok(css.includes(`:root[data-theme="${theme}"] { color-scheme: ${theme}; }`));
});

test("the page only deploys by hand, and only website/", () => {
  const flow = fs.readFileSync(path.join(root, ".github/workflows/static.yml"), "utf8").replace(/\r/g, "");
  assert.match(flow, /\non:\n  workflow_dispatch:\n\npermissions:/);
  assert.match(flow, /path: website\/\n/);
});
