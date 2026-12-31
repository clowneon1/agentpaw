// Run: node --test app/tests/update.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { tabDot, updateText, whatsNew } from "../src/update.ts";
import { blobUrl, remembered } from "../src/sheetCache.ts";

const update = { version: "1.2.0", newer: true, notes: "", body: "", bytes: 5 };

test("About says what is happening with updates", () => {
  assert.equal(updateText(null, null), "Checking for updates…");
  assert.equal(updateText({ ...update, newer: false }, null), "You're on the latest version.");
  assert.equal(updateText(update, null), "Version 1.2.0 is here.");
  assert.equal(updateText(update, 0), "Downloading version 1.2.0: 0%");
  assert.match(updateText(update, 100), /^Installing/);
});

test("what's new is the points above the first heading, as plain text", () => {
  const body = "Intro.\r\n\r\n- **`/hatch` it.** Get [more](https://x.y/z) pets.\r\n- No bold here\r\n\r\n## Install\r\n\r\n- Run it";
  assert.deepEqual(whatsNew(body), [{ title: "/hatch it.", text: "Get more pets." }, { title: "", text: "No bold here" }]);
  assert.deepEqual(whatsNew(""), []);
  assert.deepEqual(whatsNew("Only words."), []);
});

test("a sheet is loaded once, however many poses ask for it, until it changes", async () => {
  let loads = 0;
  const sheets = remembered(async (id) => `${id}${++loads}`);
  assert.deepEqual(await Promise.all([sheets.get("fox"), sheets.get("fox"), sheets.get("cat")]), ["fox1", "fox1", "cat2"]);
  sheets.forget("fox");
  assert.equal(await sheets.get("fox"), "fox3");
});

test("a sheet that failed to load is tried again", async () => {
  let fail = true;
  const sheets = remembered(async () => {
    if (fail) throw new Error("no");
    return "ok";
  });
  await assert.rejects(sheets.get("fox"));
  fail = false;
  assert.equal(await sheets.get("fox"), "ok");
});

test("a sheet's text becomes a short address for the same picture", async () => {
  const url = await blobUrl(`data:image/png;base64,${btoa("x".repeat(5000))}`);
  assert.ok(url.startsWith("blob:") && url.length < 100);
  const blob = await (await fetch(url)).blob();
  assert.deepEqual([blob.type, blob.size], ["image/png", 5000]);
});

test("About has a dot for a newer version, Hooks for a new hook, and no other tab", () => {
  assert.equal(tabDot("about", update, false), "Version 1.2.0 is here");
  assert.equal(tabDot("about", { ...update, newer: false }, true), null);
  assert.equal(tabDot("about", null, true), null);
  assert.ok(tabDot("hooks", null, true));
  assert.equal(tabDot("hooks", update, false), null);
  for (const tab of ["pet", "poses", "timings", "sounds", "general"]) assert.equal(tabDot(tab, update, true), null, tab);
});
