// Draws the second ten avatars made for the avatar gallery (agentpaw-avatars).
//
//   node tools/make-sheets/soft.mjs bada|puddle|quilt|pippin|berry|blub|nimbus|socks|genda|pocket out.png
//
// They are drawn on a canvas in Edge or Chrome: soft/brush.js is the line, soft/cast.js the ten,
// soft/moves.mjs their actions and soft/stage.js puts a pose in a frame. scenes.mjs has what is each one's
// own, and props.mjs draws the small things.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../../app/src/actions.ts";
import { SHEET_H, SHEET_W, renderPng } from "./maple.mjs";
import { IDS, movesOf } from "./soft/moves.mjs";

const SHARP = 2; // frames are drawn this much larger, then made smaller
const read = (name) => fs.readFileSync(new URL(`./soft/${name}.js`, import.meta.url), "utf8");

const PROPS = fs.readFileSync(new URL("./props.mjs", import.meta.url), "utf8").replace("export function", "function");

/** Where every pose goes: [x, y, pose, seed]. The seed keeps the grain still within an action. */
export function framesOf(id) {
  const moves = movesOf(id);
  return ACTIONS.flatMap((a, n) => moves[a.id].map((pose, i) => [(a.half * 8 + i) * 192, a.row * 208, pose, IDS.indexOf(id) * 97 + n * 13 + 5]));
}

/** The page that draws a sheet as soon as it opens; `scale` draws the same frames larger. */
export const softPage = (id, { frames = framesOf(id), width = SHEET_W, height = SHEET_H, scale = 1 } = {}) => `<canvas id="sheet" width="${width}" height="${height}" style="display:block"></canvas><script>
${["brush", "cast"].map(read).join("\n")}
${PROPS}
${read("stage")}
const out=document.getElementById("sheet").getContext("2d"),big=document.createElement("canvas");big.width=${192 * SHARP * scale};big.height=${208 * SHARP * scale};const g=big.getContext("2d",{willReadFrequently:true});
out.imageSmoothingQuality="high";
for(const[x,y,pose,seed]of ${JSON.stringify(frames)}){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,big.width,big.height);g.scale(${SHARP * scale},${SHARP * scale});stage(g,"${id}",pose,seed);out.drawImage(big,x,y,${192 * scale},${208 * scale})}
document.title="done";
</script>`;

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [, , id, out] = process.argv;
  if (!IDS.includes(id) || !out) throw new Error(`node tools/make-sheets/soft.mjs ${IDS.join("|")} out.png`);
  renderPng(softPage(id), SHEET_W, SHEET_H, path.resolve(out));
}
