// Run: node --test tools/logo/logo.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ICONS, readIco, writeIco } from "./logo.mjs";

const icon = (f) => fs.readFileSync(path.join(ICONS, f));
const pngSize = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("every icon the app ships exists at the size its name says", () => {
  const { bundle } = JSON.parse(fs.readFileSync(path.join(ICONS, "../tauri.conf.json"), "utf8"));
  for (const f of bundle.icon) assert.ok(icon(path.basename(f)).length > 0, f);
  for (const f of fs.readdirSync(ICONS).filter((n) => /^\D*\d+x\d+/.test(n))) {
    const size = parseInt(f.match(/\d+/)[0]) * (f.includes("@2x") ? 2 : 1);
    assert.deepEqual(pngSize(icon(f)), [size, size], f);
  }
  assert.deepEqual(pngSize(icon("tray.png")), [32, 32]);
});

test("the Windows icon has every size, and small ones are the plain paw", () => {
  const pictures = readIco(icon("icon.ico"));
  assert.deepEqual(pictures.map((p) => p.size), [16, 24, 32, 48, 64, 256]);
  for (const p of pictures) assert.deepEqual(pngSize(p.png), [p.size, p.size]);
  assert.ok(!icon("tray.png").equals(icon("32x32.png")), "the tray icon has no prompt");
  assert.deepEqual(readIco(writeIco(pictures)), pictures);
});

test("the website shows the same logo as the app", () => {
  assert.ok(fs.readFileSync(path.join(ICONS, "../../../website/assets/icon.png")).equals(icon("128x128@2x.png")));
});
