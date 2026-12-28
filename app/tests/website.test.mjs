// The public page in website/: its links and pictures exist, its moves match the app's, and it is
// only ever deployed by hand.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ACTIONS as APP } from "../src/actions.ts";
import { CAST, landing, LARGE, MOVES, readCommand, SMALL, STATES } from "../../website/cast.js";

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
  for (const script of fs.readdirSync(site).filter((f) => f.endsWith(".js"))) {
    for (const [, file] of read(script).matchAll(/from "\.\/([^"]+)"/g)) assert.ok(fs.existsSync(path.join(site, file)), `${script}: ${file}`);
  }
  assert.ok(fs.existsSync(path.join(site, read("index.html").match(/agentpaw\/(assets\/[^"]+)"/)[1])));
});

test("the site's moves are the app's, in the same cells", () => {
  for (const [id, row, half] of MOVES) {
    const move = APP.find((a) => a.id === id);
    assert.deepEqual([move?.row, move?.half], [row, half], id);
  }
  assert.ok([...STATES.map((s) => s.move), ...SMALL].every((id) => MOVES.some(([m]) => m === id)));
});

test("every character has its two sheets, and the first three are the ones that ship", () => {
  for (const { id } of CAST) for (const f of [`${id}.webp`, `${id}-small.webp`]) assert.ok(fs.existsSync(path.join(site, "assets/pets", f)), f);
  assert.equal(fs.readdirSync(path.join(site, "assets/pets")).length, CAST.length * 2);
  assert.deepEqual(CAST.filter((c) => c.builtIn).map((c) => c.id).sort(), fs.readdirSync(path.join(root, "app/public/pets")).sort());
});

test("the characters shown big have a sharp sheet with the moves they are shown in", () => {
  assert.deepEqual(fs.readdirSync(path.join(site, "assets/large")).sort(), Object.keys(LARGE).map((id) => `${id}.webp`).sort());
  for (const [id, moves] of Object.entries(LARGE)) assert.ok(CAST.some((c) => c.id === id) && moves.every((move) => MOVES.some(([m]) => m === move)), id);
  for (const [, id, move] of read("index.html").matchAll(/data-who="(\w+)" data-move="(\w+)"/g)) assert.ok(LARGE[id].includes(move) && LARGE[id].includes("petted"), id);
  for (const id of JSON.parse(read("app.js").match(/const sleepers = (\[[^\]]+\])/)[1])) assert.deepEqual(LARGE[id], ["sleep", "idle"], id);
});

test("the page opens with Claude waiting for the visitor", () => {
  assert.match(read("index.html"), /<body id="top" data-state="wait">/);
  assert.match(read("app.js"), /setState\("wait"\);\s+requestAnimationFrame/);
});

test("the page has everything its scripts look for", () => {
  const html = read("index.html");
  for (const script of ["app.js", "playground.js"]) for (const [, id] of read(script).matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(html.includes(`id="${id}"`), `${script}: #${id}`);
  assert.match(html, /id="states" role="group" aria-label="What Claude is doing"/);
});

test("each group of questions has a pet, with moves it knows", () => {
  const faq = read("faq.html"), pets = [...faq.matchAll(/class="pet" data-who="(\w+)" data-move="([\w-]+)"/g)];
  assert.equal(pets.length, faq.split('class="ask').length - 1 - faq.split('class="ask-head').length + 1);
  for (const [, id, move] of pets) assert.ok(CAST.some((c) => c.id === id) && MOVES.some(([m]) => m === move), id);
  for (const [, act] of faq.matchAll(/data-act="([\w-]+)"/g)) assert.ok(MOVES.some(([m]) => m === act), act);
});

test("the prompt reads /hatch and /release the way the app does", () => {
  assert.deepEqual(readCommand("/hatch ember Rusty"), { cmd: "hatch", who: "ember", name: "Rusty" });
  assert.deepEqual(readCommand("  /HATCH Yuzu  Little Biscuit "), { cmd: "hatch", who: "yuzu", name: "Little Biscuit" });
  assert.equal(readCommand("/hatch slime").name, "Slime");
  assert.deepEqual(readCommand("/hatch biscuit"), { cmd: "hatch", who: "socks", name: "Biscuit" }, "by name when it is not the id");
  assert.equal(readCommand("/hatch", 0.999).who, CAST.at(-1).id);
  assert.equal(readCommand(`/hatch slime ${"x".repeat(40)}`).name.length, 24);
  assert.deepEqual(readCommand("/release Rusty"), { cmd: "release", name: "Rusty" });
  assert.match(readCommand("/hatch dragon").error, /No character is called dragon/);
  assert.match(readCommand("hello").error, /Try \/hatch/);
  assert.ok(readCommand("").error);
});

test("a falling pet lands on the first thing under its feet", () => {
  const box = { left: 100, right: 200, top: 50 }, bar = { left: 0, right: 500, top: 90 };
  assert.equal(landing([bar, box], 150, 40, 95), box);
  assert.equal(landing([bar, box], 300, 40, 95), bar, "beside the box");
  assert.equal(landing([bar, box], 150, 60, 80), null, "already below the box");
  assert.equal(landing([bar, box], 150, 50, 50), box, "standing still");
});

test("both pages can switch theme, and set a saved one before they are drawn", () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<button[^>]*id="theme"/, page);
    assert.ok(html.indexOf('<script src="theme.js">') > 0 && html.indexOf("theme.js") < html.indexOf("styles.css"), page);
  }
  const css = read("styles.css");
  // Everyone starts with the light pastels, whatever their system is set to.
  assert.match(css, /\n  color-scheme: light;/);
  assert.doesNotMatch(css + read("theme.js"), /prefers-color-scheme/);
  for (const name of ["ground", "ink", "quiet", "line", ...STATES.map((s) => s.move).filter((m) => m !== "sleep")]) assert.match(css, new RegExp(`--${name}: light-dark\\(`), name);
  for (const theme of ["light", "dark"]) assert.ok(css.includes(`:root[data-theme="${theme}"] { color-scheme: ${theme}; }`));
});

test("the page only deploys by hand, and only website/", () => {
  const flow = fs.readFileSync(path.join(root, ".github/workflows/static.yml"), "utf8").replace(/\r/g, "");
  assert.match(flow, /\non:\n  workflow_dispatch:\n\npermissions:/);
  assert.match(flow, /path: website\/\n/);
});

test("the character wall names no number, which would go stale, and says how to share one", () => {
  const wall = read("index.html").split('id="cast"')[1].split("</section>")[0];
  assert.doesNotMatch(wall, /\d+ characters/);
  assert.match(wall, /agentpaw-avatars#send-it-in/);
});

test("the download links fetch the installer itself, under the name each release gives it", () => {
  const release = fs.readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8");
  assert.match(release, /gh release create "\$TAG" out\/\*-setup\.exe agentpaw-setup\.exe /);
  const links = [...read("index.html").matchAll(/href="([^"]*\/releases\/[^"]*)"/g)].map((m) => m[1]);
  assert.equal(links.length, 3);
  for (const link of links) assert.equal(link, "https://github.com/clowneon1/agentpaw/releases/latest/download/agentpaw-setup.exe");
  for (const page of PAGES) assert.match(read(page), /class="star" href="https:\/\/github\.com\/clowneon1\/agentpaw"/);
});

test("the questions say how to update, with the words the app uses", () => {
  const faq = read("faq.html");
  const settings = fs.readFileSync(path.join(root, "app/src/Settings.tsx"), "utf8");
  const gallery = fs.readFileSync(path.join(root, "app/src/GalleryView.tsx"), "utf8");
  assert.ok(faq.includes("<b>Update now</b>") && settings.includes("Update now"));
  assert.ok(faq.includes("<b>Installed</b>") && gallery.includes('name: "Installed"'));
});
