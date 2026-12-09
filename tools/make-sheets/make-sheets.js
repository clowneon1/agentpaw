// Draws the default character sheets: 8 columns x 9 rows of 192x208 frames, PNG with alpha.
// Rows follow the default poses in app/src/petStates.ts: 0 idle, 2 success, 3 wait,
// 5 error (sleep at columns 5-6), 6 think, 7 work. Other rows repeat idle.
// Run: node tools/make-sheets/make-sheets.js   (writes app/public/pets/<id>/<id>.png; import it from Settings, Pet tab)
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const FW = 192, FH = 208, COLS = 8, ROWS = 9;
const W = FW * COLS, H = FH * ROWS;

const CHARACTERS = [
  { id: "pixel-slime", name: "Pixel Slime", body: [110, 200, 120], dark: [60, 140, 70], shape: "slime" },
  { id: "byte-ghost", name: "Byte Ghost", body: [235, 235, 250], dark: [150, 150, 190], shape: "ghost" },
  { id: "bolt-bot", name: "Bolt Bot", body: [140, 170, 210], dark: [70, 90, 130], shape: "bot" },
  { id: "pip-penguin", name: "Pip Penguin", body: [50, 60, 80], dark: [30, 35, 50], shape: "penguin" },
];

function crcTable() {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
}
const CRC = crcTable();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(rgba) {
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    rgba.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeCanvas() {
  const buf = Buffer.alloc(W * H * 4);
  const set = (x, y, [r, g, b], a = 255) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
  };
  const ellipse = (cx, cy, rx, ry, color, clip) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1 && (!clip || clip(x, y))) set(x, y, color);
      }
  };
  const rect = (x0, y0, w, h, color) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, color);
  };
  return { buf, set, ellipse, rect };
}

const INK = [40, 40, 55];
const WHITE = [255, 255, 255];
const PINK = [255, 150, 170];
const BLUE = [110, 170, 255];
const GOLD = [255, 210, 80];
const SCREEN = [60, 70, 90];
const ORANGE = [255, 160, 60];

// One frame. state: idle, success, wait, error, sleep, think, work. t: 0..1 through the loop.
function drawFrame(c, ch, col, row, state, t) {
  const ox = col * FW, oy = row * FH;
  const wave = Math.sin(t * Math.PI * 2);
  let bob = wave * 3;
  if (state === "success") bob = -Math.abs(Math.sin(t * Math.PI * 2)) * 14;
  if (state === "wait") bob = -Math.abs(wave) * 6;
  if (state === "sleep") bob = 2;
  const cx = ox + FW / 2, cy = oy + 120 + bob;

  // Shadow.
  c.ellipse(cx, oy + 186, 52 - bob, 8, [0, 0, 0], (x, y) => (x + y) % 2 === 0);

  // Body.
  if (ch.shape === "slime") {
    c.ellipse(cx, cy + 6, 62, 52, ch.dark);
    c.ellipse(cx, cy + 2, 58, 48, ch.body);
    c.ellipse(cx - 22, cy - 22, 10, 6, WHITE);
  } else if (ch.shape === "ghost") {
    c.ellipse(cx, cy - 6, 52, 54, ch.dark);
    c.ellipse(cx, cy - 8, 49, 51, ch.body);
    c.rect(Math.round(cx - 49), Math.round(cy - 8), 98, 46, ch.body);
    for (let i = 0; i < 5; i++) {
      const wx = cx - 40 + i * 20, wy = cy + 38 + Math.sin(t * Math.PI * 2 + i) * 3;
      c.ellipse(wx, wy, 10, 9, ch.body);
    }
  } else if (ch.shape === "penguin") {
    const flap = state === "success" || state === "wait" ? wave * 10 : wave * 2;
    c.ellipse(cx + 22, oy + 184, 14, 6, ORANGE);
    c.ellipse(cx - 22, oy + 184, 14, 6, ORANGE);
    c.ellipse(cx - 52, cy + 6 - flap, 12, 30, ch.dark);
    c.ellipse(cx + 52, cy + 6 + flap, 12, 30, ch.dark);
    c.ellipse(cx, cy - 4, 50, 62, ch.dark);
    c.ellipse(cx, cy - 2, 47, 59, ch.body);
    c.ellipse(cx, cy + 18, 34, 38, WHITE);
    c.ellipse(cx - 16, cy - 16, 15, 15, WHITE);
    c.ellipse(cx + 16, cy - 16, 15, 15, WHITE);
    c.ellipse(cx, cy - 2, 10, 6, ORANGE);
  } else {
    c.rect(Math.round(cx - 3), Math.round(cy - 78), 6, 20, ch.dark);
    c.ellipse(cx, cy - 80, 7, 7, state === "error" ? [255, 90, 90] : GOLD);
    c.rect(Math.round(cx - 54), Math.round(cy - 58), 108, 96, ch.dark);
    c.rect(Math.round(cx - 50), Math.round(cy - 54), 100, 88, ch.body);
    c.rect(Math.round(cx - 40), Math.round(cy - 40), 80, 44, SCREEN);
  }

  // Face.
  const ey = cy - 14;
  const eyeColor = ch.shape === "bot" ? [120, 240, 255] : INK;
  if (state === "sleep") {
    c.rect(Math.round(cx - 26), Math.round(ey), 16, 4, eyeColor);
    c.rect(Math.round(cx + 10), Math.round(ey), 16, 4, eyeColor);
    const z = (col % 2) * 8;
    c.rect(Math.round(cx + 40), Math.round(oy + 40 - z), 12, 3, INK);
  } else if (state === "success") {
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i / 9) * Math.PI;
      c.ellipse(cx - 18 + Math.cos(a) * 8, ey + 4 + Math.sin(a) * 8, 2, 2, eyeColor);
      c.ellipse(cx + 18 + Math.cos(a) * 8, ey + 4 + Math.sin(a) * 8, 2, 2, eyeColor);
    }
  } else if (state === "error") {
    for (let i = -6; i <= 6; i++) {
      c.ellipse(cx - 18 + i, ey + i, 2, 2, eyeColor);
      c.ellipse(cx - 18 + i, ey - i, 2, 2, eyeColor);
      c.ellipse(cx + 18 + i, ey + i, 2, 2, eyeColor);
      c.ellipse(cx + 18 + i, ey - i, 2, 2, eyeColor);
    }
    c.ellipse(cx - 24, ey + 14 + t * 30, 4, 6, BLUE);
  } else {
    const blink = state === "idle" && col === 2;
    const look = state === "think" ? -6 : 0;
    if (blink) {
      c.rect(Math.round(cx - 24), Math.round(ey), 12, 3, eyeColor);
      c.rect(Math.round(cx + 12), Math.round(ey), 12, 3, eyeColor);
    } else {
      c.ellipse(cx - 18 + look, ey - (state === "think" ? 4 : 0), 6, 8, eyeColor);
      c.ellipse(cx + 18 + look, ey - (state === "think" ? 4 : 0), 6, 8, eyeColor);
      if (ch.shape !== "bot") {
        c.ellipse(cx - 16 + look, ey - 3, 2, 2, WHITE);
        c.ellipse(cx + 20 + look, ey - 3, 2, 2, WHITE);
      }
    }
  }
  if (ch.shape !== "bot" && state !== "sleep") {
    c.ellipse(cx - 34, ey + 14, 7, 4, PINK);
    c.ellipse(cx + 34, ey + 14, 7, 4, PINK);
  }

  // Props.
  if (state === "wait") {
    c.rect(Math.round(cx + 52), Math.round(oy + 30), 8, 30, GOLD);
    c.rect(Math.round(cx + 52), Math.round(oy + 66), 8, 8, GOLD);
  }
  if (state === "think") {
    c.ellipse(cx + 46, oy + 56, 6, 6, WHITE);
    c.ellipse(cx + 58, oy + 40, 9, 9, WHITE);
    c.ellipse(cx + 70, oy + 22, 13, 12, WHITE);
  }
  if (state === "work") {
    c.rect(Math.round(cx - 46), Math.round(oy + 160), 92, 10, [90, 95, 110]);
    c.rect(Math.round(cx - 40), Math.round(oy + 128), 80, 34, [120, 125, 140]);
    const key = col % 4;
    c.rect(Math.round(cx - 30 + key * 16), Math.round(oy + 162), 10, 4, GOLD);
  }
  if (state === "success") {
    for (let i = 0; i < 4; i++) {
      const a = t * Math.PI * 2 + i * (Math.PI / 2);
      c.ellipse(cx + Math.cos(a) * 80, oy + 70 + Math.sin(a) * 30, 4, 4, GOLD);
    }
  }
}

function rowState(row, col) {
  if (row === 5) return col >= 5 ? "sleep" : "error";
  return { 0: "idle", 2: "success", 3: "wait", 6: "think", 7: "work" }[row] || "idle";
}

const outRoot = path.join(__dirname, "..", "..", "app", "public", "pets");
for (const ch of CHARACTERS) {
  const c = makeCanvas();
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) drawFrame(c, ch, col, row, rowState(row, col), col / COLS);
  const dir = path.join(outRoot, ch.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${ch.id}.png`), png(c.buf));
  fs.writeFileSync(
    path.join(dir, "pet.json"),
    JSON.stringify({ id: ch.id, displayName: ch.name, spritesheetPath: `${ch.id}.png`, frameWidth: FW, frameHeight: FH }, null, 2) + "\n",
  );
  console.log("wrote", ch.id);
}
