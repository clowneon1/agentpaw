#!/usr/bin/env node
// Fits a generated page of poses into an exact pet sheet, from a terminal. The fitting itself is
// app/src/fitCore.ts (the Character window uses the same code); this file reads and writes PNG.
//
//   node tools/fit-sheet/fit-sheet.mjs <page.png> <out.png> [<page-b.png>]
//   node tools/fit-sheet/fit-sheet.mjs --halves <out.png> <a-left.png> <a-right.png> [<b-left.png> <b-right.png>]
//
// With a second page, the two are stacked into one character sheet (Page A rows 0-8, Page B
// rows 9-17). With --halves, each page comes as two 9 x 8 pictures (poses 1-8, poses 9-16) that
// are fitted one by one and joined. Input: 8-bit RGB or RGBA PNG, not interlaced.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { fitPage, joinHalves, stackPages } from "../../app/src/fitCore.ts";

// ---------- PNG ----------

export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG file");
  let pos = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    pos += 12 + len;
  }
  if (depth !== 8 || (type !== 6 && type !== 2) || interlace !== 0) {
    throw new Error(`unsupported PNG: depth ${depth}, colour type ${type}, interlace ${interlace}`);
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      out[o] = line[x * bpp];
      out[o + 1] = line[x * bpp + 1];
      out[o + 2] = line[x * bpp + 2];
      out[o + 3] = bpp === 4 ? line[x * bpp + 3] : 255;
    }
    prev = line;
  }
  return { width, height, rgba: out };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff;
  for (const b of td) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, td, crc]);
}

export function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}


function fitFile(path) {
  const result = fitPage(decodePng(fs.readFileSync(path)));
  console.log(`${path}: rows found ${result.found.length}; poses per row ${result.found.join(", ")}`);
  for (const note of result.notes) console.log(`  note: ${note}`);
  if (!result.sheet) throw new Error(result.problems.join(" "));
  return result.sheet;
}

const USAGE = [
  "usage: node tools/fit-sheet/fit-sheet.mjs <page.png> <out.png> [<page-b.png>]",
  "       node tools/fit-sheet/fit-sheet.mjs --halves <out.png> <a-left.png> <a-right.png> [<b-left.png> <b-right.png>]",
].join("\n");

/** Reads the arguments: the output file and each page as one whole picture or two halves. Null if wrong. */
export function parseArgs(args) {
  if (args[0] === "--halves") {
    const [output, ...files] = args.slice(1);
    if (!output || (files.length !== 2 && files.length !== 4)) return null;
    const pages = [files.slice(0, 2)];
    if (files.length === 4) pages.push(files.slice(2, 4));
    return { output, pages };
  }
  const [input, output, pageB, ...extra] = args;
  if (!input || !output || extra.length) return null;
  return { output, pages: pageB ? [[input], [pageB]] : [[input]] };
}

function fitPageFiles(files) {
  return files.length === 2 ? joinHalves(fitFile(files[0]), fitFile(files[1])) : fitFile(files[0]);
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.error(USAGE);
    process.exit(2);
  }
  const { output, pages } = parsed;
  const sheet = stackPages(fitPageFiles(pages[0]), pages[1] ? fitPageFiles(pages[1]) : null);
  fs.writeFileSync(output, encodePng(sheet.width, sheet.height, Buffer.from(sheet.rgba)));
  console.log(`wrote ${output}: ${sheet.width}x${sheet.height}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    main();
  } catch (e) {
    console.error(`fit-sheet: ${e.message}`);
    process.exit(1);
  }
}
