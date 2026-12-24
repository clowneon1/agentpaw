// The agentpaw logo, a cat's paw with a terminal prompt in its pad, and every icon made from it.
//
//   node tools/logo/logo.mjs      needs `npm install` in app/, for the Tauri icon command
//
// Writes app/src-tauri/icons/ and the website's icon. Below 32 pixels, and in the tray, the prompt
// would only be a smudge, so those are a plain paw.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GINGER = "#f6a552", INK = "#2b1d18", CREAM = "#fff3df";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ICONS = path.join(root, "app/src-tauri/icons");
export const SMALL = 32; // the prompt shows from this size up

const toe = (x, y, rx, ry, r) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${r} ${x} ${y})"/>`;
const stroke = (d, colour) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`;

export const logoSvg = ({ prompt = true } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="116" fill="${GINGER}"/>
  <g fill="${INK}">${toe(112, 228, 41, 55, -24)}${toe(203, 142, 44, 61, -7)}${toe(309, 142, 44, 61, 7)}${toe(400, 228, 41, 55, 24)}
    <path d="M256,228 C322,228 392,310 392,372 C392,424 350,440 310,430 C286,424 272,422 256,422 C240,422 226,424 202,430 C162,440 120,424 120,372 C120,310 190,228 256,228 Z"/></g>
  ${prompt ? stroke("M196,302 L240,344 L196,386", CREAM) + stroke("M266,386 H322", GINGER) : ""}
</svg>
`;

/** The pictures in an .ico file. */
export function readIco(ico) {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const at = 6 + 16 * i, from = ico.readUInt32LE(at + 12);
    return { size: ico[at] || 256, png: ico.subarray(from, from + ico.readUInt32LE(at + 8)) };
  });
}

export function writeIco(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let from = head.length;
  pictures.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head[at] = head[at + 1] = size % 256; // 0 means 256
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(from, at + 12);
    from += png.length;
  });
  return Buffer.concat([head, ...pictures.map((p) => p.png)]);
}

function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agentpaw-logo-"));
  const make = (name, svg) => {
    const file = path.join(tmp, `${name}.svg`), out = path.join(tmp, name);
    fs.writeFileSync(file, svg);
    execFileSync(process.execPath, [path.join(root, "app/node_modules/@tauri-apps/cli/tauri.js"), "icon", file, "-o", out], { cwd: path.join(root, "app"), stdio: "ignore" });
    return (icon) => fs.readFileSync(path.join(out, icon));
  };
  const full = make("full", logoSvg()), plain = make("plain", logoSvg({ prompt: false }));

  const files = fs.readdirSync(ICONS).filter((f) => !["icon.ico", "tray.png"].includes(f));
  for (const f of files) fs.writeFileSync(path.join(ICONS, f), (parseInt(f.match(/\d+/)?.[0] ?? 512) < SMALL ? plain : full)(f));
  const small = readIco(plain("icon.ico"));
  const mixed = readIco(full("icon.ico")).map((p) => (p.size < SMALL ? small.find((s) => s.size === p.size) : p));
  fs.writeFileSync(path.join(ICONS, "icon.ico"), writeIco(mixed.sort((a, b) => a.size - b.size)));
  fs.writeFileSync(path.join(ICONS, "tray.png"), plain("32x32.png"));
  fs.writeFileSync(path.join(root, "website/assets/icon.png"), full("128x128@2x.png"));
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
