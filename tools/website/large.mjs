// Redraws the characters the website shows big, at twice the size or more: website/assets/large/<id>.webp,
// one row for each move of LARGE in website/cast.js.
//   node tools/website/large.mjs [id ...]        needs Python with Pillow, and Edge or Chrome
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../../app/src/actions.ts";
import { FRAMES, LARGE, MOVES } from "../../website/cast.js";
import { artOf, AVATARS, drawOf } from "../make-sheets/gallery.mjs";
import { FH, FW, renderPng, sheetSvg } from "../make-sheets/maple.mjs";
import { framesOf, softPage } from "../make-sheets/soft.mjs";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../website/assets/large");
const ROOMS = ["spike", "quackers", "puddle"]; // these are shown larger than the ones asleep

function draw(id, png) {
  const scale = ROOMS.includes(id) ? 2.5 : 2, w = FW * FRAMES, h = FH * LARGE[id].length;
  const moves = LARGE[id].map((name, to) => {
    const [, row, half] = MOVES.find(([m]) => m === name);
    return { id: ACTIONS.find((a) => a.row === row && a.half === half).id, row, half, to };
  });
  if (id === "maple" || AVATARS[id]) {
    const svg = sheetSvg(moves.map((m) => ({ id: m.id, row: m.to, half: 0 })), id === "maple" ? {} : { art: artOf(id), draw: drawOf(id), defs: "" });
    renderPng(svg.replace(/width="\d+" height="\d+"/, `width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"`), w * scale, h * scale, png);
  } else {
    const all = framesOf(id);
    const frames = moves.flatMap((m) => all.filter(([x, y]) => y === m.row * FH && Math.floor(x / w) === m.half).map(([x, , pose, seed]) => [(x % w) * scale, m.to * FH * scale, pose, seed]));
    renderPng(softPage(id, { frames, width: w * scale, height: h * scale, scale }), w * scale, h * scale, png);
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agentpaw-large-"));
fs.mkdirSync(out, { recursive: true });
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(LARGE)) {
  const png = path.join(tmp, `${id}.png`);
  draw(id, png);
  execFileSync("python", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], quality=80, alpha_quality=85, method=6)", png, path.join(out, `${id}.webp`)]);
  console.log(id);
}
fs.rmSync(tmp, { recursive: true, force: true });
