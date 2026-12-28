// The desktop at the top of the page: measures what pets can stand on, draws the world of world.js
// and passes on what the hands do.

import { STATES } from "./cast.js";
import { draw, dress, make, still, who } from "./draw.js";
import { GRAVITY, layout, STACK, World } from "./world.js";

const $ = (id) => document.getElementById(id);
const desktop = $("desktop"), layer = $("critters"), again = $("again"), pouch = $("pouch"), sling = $("sling"), pad = $("pad");
const [band, path] = $("aim").children;
const keys = [...desktop.querySelectorAll(".key")];
const MOST = 10;
const EGG = '<svg viewBox="0 0 100 124" aria-hidden="true"><path class="egg-top" d="M50 4C76 4 94 42 95 66L80 58 66 70 51 58 36 70 21 58 5 66C6 42 24 4 50 4Z"/><path d="M5 66 21 58 36 70 51 58 66 70 80 58 95 66C95 100 76 120 50 120S5 100 5 66Z"/></svg>';
const BUG = '<svg viewBox="0 0 48 44"><path d="M17 10Q14 3 8 4M31 10Q34 3 40 4M7 22H2M8 32L3 36M41 22h5M40 32l5 4" fill="none" stroke="#352e63" stroke-width="3" stroke-linecap="round"/><ellipse cx="24" cy="26" rx="17" ry="16" fill="#ff7f8f"/><path d="M9 19Q24 2 39 19Q24 26 9 19z" fill="#5a4aa0"/><path d="M24 23V42" stroke="#c4495f" stroke-width="2.5"/><g fill="#fff"><circle cx="18" cy="15" r="3.5"/><circle cx="30" cy="15" r="3.5"/></g><g fill="#221c48"><circle cx="18.5" cy="15.5" r="1.6"/><circle cx="29.5" cy="15.5" r="1.6"/></g><g fill="#c4495f"><circle cx="16" cy="30" r="3"/><circle cx="32" cy="30" r="3"/></g></svg>';

/** The world, and what to do when a pet is clicked while Claude waits, and when the last bug is fixed. */
export const on = { answer() {}, won() {} };
export const world = new World({
  calm: still,
  on: {
    say: chirp,
    press(ledge) {
      ledge.el.dataset.down = "yes";
      setTimeout(() => { ledge.el.dataset.down = ""; }, ledge.id === "pad" ? 260 : 220);
    },
    fixed() { again.textContent = !world.bugs ? "All fixed! Stack it again" : world.moved ? "Stack it again" : `${world.bugs} bugs in the old code`; },
    won() { on.won(); chirp(world.pets[0], "All fixed. Ship it!"); },
  },
});

// ---------- where things are ----------

const pen = document.createElement("canvas").getContext("2d");
/** The height of a line's small letters, which pets stand on. */
function letters(el, r) {
  const style = getComputedStyle(el);
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = pen.measureText("m");
  return r.top + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
}
const put = (el, x, y, w, h) => Object.assign(el.style, { left: `${x}px`, top: `${y}px` }, w && { width: `${w}px`, height: `${h}px` });

/** Measures the page, puts the toys in their places and tells the world what can be stood on. */
export function measure() {
  const d = desktop.getBoundingClientRect(), bar = $("taskbar").getBoundingClientRect().top - d.top;
  const text = Math.max($("prompt").getBoundingClientRect().bottom, desktop.querySelector(".hero-copy").getBoundingClientRect().bottom) - d.top;
  const at = layout(d.width, bar, bar - text, world.at?.box), { size, low, cup } = at;
  Object.assign(desktop.dataset, { game: at.game ? "on" : "off", keys: at.keys ? "on" : "off", low: low ? "yes" : "" });
  $("blocks").style.setProperty("--box", `${at.box}px`);
  world.place(at);
  put(sling, at.sling - 60 * size, bar - (low ? 128 : 166 * size), 120 * size, 170 * size);
  put(pouch, cup.x - 55 * size, cup.y - 42 * size, 110 * size, 84 * size);
  put(pad, at.pad.x - at.pad.wide / 2, bar - (low ? 56 : 80), at.pad.wide, low ? 60 : 85);
  keys.forEach((el, i) => put(el, at.caps[i].x - el.offsetWidth / 2, at.caps[i].y));
  put(again, at.again.x - again.offsetWidth * (low ? 1 : 0.5), at.again.y);
  world.setLedges([...desktop.querySelectorAll("[data-ledge]")].filter((el) => el.offsetWidth).map((el) => {
    const id = el.dataset.ledge;
    // Toys are where they were put, however pressed down they look now.
    if (el === pad || el === again || keys.includes(el)) return { id, el, left: el.offsetLeft, right: el.offsetLeft + el.offsetWidth, top: el.offsetTop + (el === pad ? el.offsetHeight * 0.4 : 0) };
    const r = el.getBoundingClientRect();
    return { id, el, left: r.left - d.left, right: r.right - d.left, top: (el.classList.contains("line") ? letters(el, r) : r.top) - d.top };
  }));
}

const blocks = STACK.map(([, , kind, label]) => {
  const el = make("div", { className: `block ${kind}` }, label);
  if (kind === "bug") { el.innerHTML = BUG; el.append(make("i", { textContent: "fixed" })); }
  $("blocks").append(el);
  return el;
});
again.addEventListener("click", () => world.stack());

// ---------- pets ----------

/** Says something for a while. The first pet then goes back to what Claude is doing. */
export function chirp(pet, words) {
  pet.words = words;
  clearTimeout(pet.quiet);
  pet.quiet = setTimeout(() => { pet.words = ""; }, 2600);
}

/** Adds a pet. `start` is where it stands at first; without one it hatches from an egg. */
export function hatch(id, name, start) {
  const c = who(id);
  const button = make("button", { type: "button", className: "pet" });
  button.setAttribute("aria-label", name === c.name ? `Pet ${name}` : `Pet ${name}, a ${c.name}`);
  const bubble = make("p", { className: "bubble", hidden: true });
  const stars = make("span", { className: "stars" }, make("i"), make("i"), make("i"));
  const egg = make("span", { className: "egg", innerHTML: EGG });
  egg.style.setProperty("--shell", c.egg);
  const pet = { id, name, el: make("div", { className: "critter" }, bubble, button, stars, egg), button, bubble, stars, words: "", act: "", since: 0 };
  dress(button, id);
  layer.append(pet.el);
  hold(pet);
  world.add(pet, start);
  if (world.pets.length > MOST) release(world.pets[1]);
  return pet;
}
export function release(pet) {
  world.remove(pet);
  const hadFocus = pet.el.contains(document.activeElement);
  pet.el.remove();
  if (hadFocus) $("command").focus();
}

let carrying = null;
/** Click to pet, hold and drag to carry, let go to drop or throw. A pet in the slingshot is pulled
 * back instead. Arrow keys walk and jump; down climbs into the slingshot and up lets go of it. */
function hold(pet) {
  const b = pet.button;
  let grab = null, dragged = false;
  b.addEventListener("pointerdown", (e) => {
    dragged = false;
    if (e.button || pet.egg) return;
    grab = { dx: e.clientX - pet.x, dy: e.clientY - pet.y, sx: e.clientX, sy: e.clientY, moved: false, trail: [] };
    b.setPointerCapture(e.pointerId);
  });
  b.addEventListener("pointermove", (e) => {
    if (!grab) {
      if (world.state !== "sleep" && world.now > pet.noticed && !pet.once && !pet.flying && !still) { pet.noticed = world.now + 9; world.react(pet, "notice"); }
      return;
    }
    if (!grab.moved && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 6) return;
    grab.moved = true;
    const x = e.clientX - grab.dx, y = e.clientY - grab.dy;
    if (pet.slung) return world.pull(pet, x, y);
    carrying = pet;
    grab.trail = [...grab.trail.slice(-5), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
    world.carry(pet, x, y);
  });
  const drop = (e) => {
    const g = grab;
    grab = carrying = null;
    if (!g?.moved) return;
    dragged = true;
    if (pet.held === "sling") return world.letGo(pet);
    const a = g.trail[0], z = g.trail.at(-1), secs = (z.t - a.t) / 1000, fresh = secs > 0 && e.timeStamp - z.t < 80;
    world.drop(pet, fresh ? (z.x - a.x) / secs : 0, fresh ? (z.y - a.y) / secs : 0);
  };
  b.addEventListener("pointerup", drop);
  b.addEventListener("pointercancel", drop);
  b.addEventListener("click", () => {
    if (dragged) return void (dragged = false); // the click that ends a drag is not a pat
    if (pet.egg) return;
    if (world.state === "wait") return on.answer();
    world.react(pet, "petted");
    if (pet !== world.pets[0]) chirp(pet, pet.name);
  });
  b.addEventListener("keydown", (e) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (pet.egg || (!side && e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const { game, pull } = world.at;
    if (e.key === "ArrowDown") { if (game && !world.loaded()) world.load(pet); }
    else if (pet.slung) { if (!side) world.launch(pet, pull * (0.7 + Math.random() * 0.2), -pull * (0.3 + Math.random() * 0.16)); }
    else if (side) { pet.dir = side; pet.x = world.clampX(pet.x + side * 18); if (pet.on && (pet.x < pet.on.left || pet.x > pet.on.right)) pet.on = null; }
    else if (pet.on) { pet.vy = -1050; pet.on = null; }
  });
}

// The empty band can be pulled too.
let tug = null;
pouch.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  tug = { x: e.clientX, y: e.clientY };
  world.tug = { x: 0, y: 0, held: true };
  pouch.setPointerCapture(e.pointerId);
});
pouch.addEventListener("pointermove", (e) => {
  if (!tug) return;
  const { pull, bar, cup } = world.at, x = e.clientX - tug.x, y = e.clientY - tug.y, f = Math.min(1, pull / (Math.hypot(x, y) || 1));
  Object.assign(world.tug, { x: x * f, y: Math.min(y * f, bar - cup.y - 12) });
});
const letGo = () => {
  if (tug) Object.assign(world.tug, { held: false, t: 0, fromX: world.tug.x, fromY: world.tug.y });
  tug = null;
};
pouch.addEventListener("pointerup", letGo);
pouch.addEventListener("pointercancel", letGo);

// ---------- drawing ----------

function drawPet(pet) {
  const { now, at } = world, act = world.act(pet), dizzy = pet.dizzy > now, tumbling = pet.flying || pet.wild;
  if (act !== pet.act) { pet.act = act; pet.since = now; }
  draw(pet.button, act, now - (pet.once?.move === act ? pet.once.from : pet.since));
  pet.button.style.transform = tumbling ? `rotate(${pet.turn.toFixed(1)}deg)` : dizzy && !still ? `rotate(${(Math.sin(now * 9) * 9).toFixed(1)}deg)` : act === "walk" && pet.dir < 0 ? "scaleX(-1)" : "";
  pet.el.style.transform = `translate(${pet.x.toFixed(1)}px, ${pet.y.toFixed(1)}px)`;
  Object.assign(pet.el.dataset, { egg: pet.egg, held: pet.held, dizzy: dizzy ? "yes" : "" });
  if (dizzy) [...pet.stars.children].forEach((star, i) => {
    const a = (still ? 0 : now * 8) + i * 2.094;
    star.style.transform = `translate(${(Math.cos(a) * 50).toFixed(1)}px, ${(Math.sin(a) * 13).toFixed(1)}px) scale(${(1 + Math.sin(a) * 0.28).toFixed(2)})`;
    star.style.zIndex = Math.sin(a) > 0 ? 1 : -1;
  });
  // Until the first throw, a pet in the slingshot says how it works.
  if (!pet.slung) pet.loaded = 0; else pet.loaded ||= now;
  const hint = pet.slung && !pet.held && !world.throws && now - pet.loaded > 0.9 ? "Pull me back, let go" : "";
  const words = pet.words || hint || (pet === world.pets[0] && !pet.egg ? STATES.find((s) => s.move === world.state)?.says ?? "" : "");
  if (words !== pet.bubble.textContent) { pet.bubble.textContent = words; pet.bubble.hidden = !words; pet.half = pet.bubble.offsetWidth / 2 + 8; }
  if (!words) return;
  // A bubble near the edge moves in, so it is never cut off. In a low window it is beside the slingshot.
  const beside = pet.slung && at.low;
  pet.bubble.dataset.side = beside ? "yes" : "";
  pet.bubble.style.left = `${beside ? pet.half + 62 : Math.max(pet.half, Math.min(at.width - pet.half, pet.x)) - pet.x}px`;
}

function drawGame() {
  const { cup, size, power } = world.at, pet = world.loaded();
  world.blocks.forEach((b, i) => {
    blocks[i].dataset.gone = b.gone ? "yes" : "";
    blocks[i].style.transform = `translate(${(b.x - b.w / 2).toFixed(1)}px, ${(b.y - b.h).toFixed(1)}px) rotate(${b.turn.toFixed(1)}deg)`;
  });
  desktop.dataset.sling = pet ? "full" : carrying ? "wanted" : "empty";
  const [x, y] = pet ? [pet.x, pet.y - 40] : [cup.x + (world.tug?.x ?? 0), cup.y + 8 + (world.tug?.y ?? 0)];
  band.setAttribute("d", `M${cup.x - 38 * size} ${cup.y - 4}L${x} ${y}L${cup.x + 38 * size} ${cup.y - 4}`);
  // Dots show the first part of the way it will fly.
  let dots = "";
  if (pet?.held === "sling") {
    const [vx, vy] = pet.aim.map((v) => v * power);
    if (Math.hypot(vx, vy) > 300) for (let t = 0.035; t < 0.58; t += 0.035) dots += `M${(x + vx * t).toFixed(1)} ${(y + vy * t + (GRAVITY * t * t) / 2).toFixed(1)}h.1`;
  }
  path.setAttribute("d", dots || "M0 0");
}

export function drawWorld() {
  world.pets.forEach(drawPet);
  if (world.at.game) drawGame();
}

/** Measures, puts the first pets in their places and keeps up with the size of the window. */
export function open() {
  measure();
  const watch = new ResizeObserver(measure);
  [desktop, $("prompt"), desktop.querySelector(".hero-copy"), again].forEach((el) => watch.observe(el));
  // Mochi sits in the gap the first line of the headline leaves, or on that line where the gap is too small.
  const small = world.at.width < 700, one = world.ledge("one"), two = world.ledge("two");
  const gap = Math.min(two.right - 40, Math.max(one.right + 70, two.left + (two.right - two.left) * 0.8));
  hatch("mochi", "Mochi", small ? ["one", 0.8] : ["two", (gap - two.left) / (two.right - two.left)]);
  hatch("maple", "Maple", small ? ["bar", 0.86] : ["box", 0.3]);
  hatch("slime", "Slime", ["sling"]);
  hatch("hana", "Hana", ["box", 0.88]);
}
