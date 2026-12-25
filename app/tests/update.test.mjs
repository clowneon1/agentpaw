// Run: node --test app/tests/update.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { updateText } from "../src/update.ts";
import { blobUrl, remembered } from "../src/sheetCache.ts";

const update = { version: "1.2.0", newer: true, notes: "", bytes: 5 };

test("About says what is happening with updates", () => {
  assert.equal(updateText(null, null), "Checking for updates…");
  assert.equal(updateText({ ...update, newer: false }, null), "You have the newest version.");
  assert.equal(updateText(update, null), "Version 1.2.0 is available.");
  assert.equal(updateText(update, 0), "Downloading version 1.2.0: 0%");
  assert.match(updateText(update, 100), /^Installing/);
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
