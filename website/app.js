// The page is a small desktop. Its pets stand on real things on the page (the headline, the prompt,
// the taskbar), fall when dropped, and act out what Claude is doing. One clock draws everything.

import { CAST, FRAMES, landing, MOVES, readCommand, SMALL, STATES } from "./cast.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ROW = Object.fromEntries(MOVES.map(([id], row) => [id, row]));
const FPS = Object.fromEntries(MOVES.map(([id, , , fps]) => [id, fps]));
const SMALL_ROWS = MOVES.map(([id]) => id).filter((id) => SMALL.includes(id));
const who = (id) => CAST.find((c) => c.id === id);
const GRAVITY = 2600, WALK = 46, MOST = 9;

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

let now = 0; // seconds on the page's clock, which stops on Pause

/** Shows a move's frame at `t` seconds into it. */
function draw(el, move, t, small = false) {
  const rows = small ? SMALL_ROWS.length : MOVES.length, row = small ? SMALL_ROWS.indexOf(move) : ROW[move];
  const frame = still ? 1 : Math.floor(Math.max(0, t) * FPS[move]) % FRAMES;
  el.style.backgroundPosition = `${(frame / (FRAMES - 1)) * 100}% ${(row / (rows - 1)) * 100}%`;
}
const dress = (el, id, small = false) => {
  el.classList.toggle("small-sheet", small);
  el.style.backgroundImage = `url("assets/pets/${id}${small ? "-small" : ""}.webp")`;
};

// ---------- the desktop ----------

const desktop = $("desktop"), layer = $("critters"), taskbar = $("taskbar"), pause = $("pause");
const pets = [];
let surfaces = [];
let state = "work"; // what Claude is doing
let playing = !still;

/** Where a pet can stand, measured from the page: the letters' tops, the prompt and the taskbar. */
function measure() {
  const origin = desktop.getBoundingClientRect();
  surfaces = [...desktop.querySelectorAll("[data-ledge]")].filter((el) => !el.hidden).map((el) => {
    const r = el.getBoundingClientRect();
    let top = r.top;
    if (el.dataset.ledge === "text") {
      const style = getComputedStyle(el), pen = document.createElement("canvas").getContext("2d");
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const m = pen.measureText("m");
      top = r.top + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
    }
    return { el, left: r.left - origin.left, right: r.right - origin.left, top: top - origin.top };
  });
}
const floor = () => surfaces.find((s) => s.el === taskbar);

function react(pet, move, secs = FRAMES / FPS[move]) {
  pet.once = { move, from: now, secs };
}
function say(pet, words) {
  pet.bubble.textContent = words;
  pet.bubble.hidden = !words;
  pet.wide = pet.bubble.offsetWidth / 2 + 8;
}
/** Says something for a while. */
function chirp(pet, words) {
  say(pet, words);
  window.clearTimeout(pet.quiet);
  pet.quiet = window.setTimeout(() => pet !== pets[0] || state === "idle" ? say(pet, "") : setWords(), 2600);
}

function hatch(id, name, x, { egg = true, y = -60 } = {}) {
  const c = who(id);
  const button = make("button", { type: "button", className: "pet" });
  button.setAttribute("aria-label", name === c.name ? `Pet ${name}` : `Pet ${name}, a ${c.name}`);
  const bubble = make("p", { className: "bubble", hidden: true });
  const el = make("div", { className: "critter" }, bubble, button);
  const pet = { id, name, el, button, bubble, x, y, vx: 0, vy: 0, on: null, dir: 1, once: null, since: now, walk: 0, rest: now + 3 + Math.random() * 6, place: null, noticed: 0, crack: null };
  dress(button, id);
  if (egg && !still) {
    pet.crack = Infinity;
    el.classList.add("in-egg");
    const shell = make("span", { className: "egg" });
    shell.style.setProperty("--shell", c.egg);
    shell.innerHTML = '<svg viewBox="0 0 100 124" aria-hidden="true"><g class="egg-top"><path d="M50 4C76 4 94 42 95 66L80 58 66 70 51 58 36 70 21 58 5 66C6 42 24 4 50 4Z"/></g><g class="egg-base"><path d="M5 66 21 58 36 70 51 58 66 70 80 58 95 66C95 100 76 120 50 120S5 100 5 66Z"/></g></svg>';
    el.append(shell);
  }
  pets.push(pet);
  layer.append(el);
  hold(pet);
  if (pets.length > MOST) release(pets[1]);
  return pet;
}

function release(pet) {
  pets.splice(pets.indexOf(pet), 1);
  const hadFocus = pet.el.contains(document.activeElement);
  pet.el.remove();
  if (hadFocus) $("command").focus();
}

/** Click to pet, hold and drag to carry, let go to drop or throw. Arrow keys walk and jump. */
function hold(pet) {
  const b = pet.button;
  let grab = null, dragged = false;
  b.addEventListener("pointerdown", (e) => {
    if (e.button || pet.crack) return;
    grab = { dx: e.clientX - pet.x, dy: e.clientY - pet.y, sx: e.clientX, sy: e.clientY, moved: false, trail: [] };
    b.setPointerCapture(e.pointerId);
  });
  b.addEventListener("pointermove", (e) => {
    if (!grab) {
      if (state !== "sleep" && now > pet.noticed && !pet.once && !still) { pet.noticed = now + 9; react(pet, "notice"); }
      return;
    }
    if (!grab.moved && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 6) return;
    if (!grab.moved) {
      grab.moved = pet.held = true;
      pet.on = null;
      pet.walk = 0;
      pet.once = null;
      pet.el.classList.add("held");
    }
    grab.trail = [...grab.trail.slice(-5), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
    pet.x = clampX(e.clientX - grab.dx);
    pet.y = Math.max(60, Math.min(floor().top, e.clientY - grab.dy));
  });
  const drop = (e) => {
    if (grab?.moved) {
      dragged = true;
      const a = grab.trail[0], z = grab.trail.at(-1), secs = (z.t - a.t) / 1000;
      const fresh = secs > 0 && e.timeStamp - z.t < 80;
      pet.vx = fresh ? Math.max(-1400, Math.min(1400, (z.x - a.x) / secs)) : 0;
      pet.vy = fresh ? Math.max(-1500, Math.min(900, (z.y - a.y) / secs)) : 0;
      pet.held = false;
      pet.el.classList.remove("held");
    }
    grab = null;
  };
  b.addEventListener("pointerup", drop);
  b.addEventListener("pointercancel", drop);
  b.addEventListener("click", () => {
    if (dragged) return void (dragged = false); // the click that ends a drag is not a pat
    if (pet.crack) return;
    if (state === "wait") return answer();
    react(pet, "petted");
    if (pet !== pets[0]) chirp(pet, pet.name);
  });
  b.addEventListener("keydown", (e) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (pet.crack || (!side && e.key !== "ArrowUp")) return;
    e.preventDefault();
    if (side) { pet.dir = side; pet.x = clampX(pet.x + side * 18); if (pet.on && (pet.x < pet.on.left || pet.x > pet.on.right)) pet.on = null; }
    else if (pet.on) { pet.vy = -1050; pet.on = null; }
  });
}
const clampX = (x) => Math.max(50, Math.min(desktop.clientWidth - 50, x));

function move(pet, dt) {
  if (pet.held) return;
  if (!pet.on) {
    const before = pet.y;
    pet.vy = Math.min(1800, pet.vy + GRAVITY * dt);
    pet.y += pet.vy * dt;
    pet.x += pet.vx * dt;
    if (pet.x !== clampX(pet.x)) { pet.x = clampX(pet.x); pet.vx *= -0.5; }
    if (pet.vy <= 0) return;
    const under = landing(pet.place ? surfaces.filter((s) => s.el === pet.place) : surfaces, pet.x, before, pet.y) ?? (pet.y >= floor().top ? floor() : null);
    if (!under) return;
    if (pet.crack === Infinity) { pet.crack = now + 1.1; pet.el.classList.add("cracking"); }
    else if (pet.vy > 500) react(pet, "landing");
    Object.assign(pet, { place: null, on: under, y: under.top, vx: 0, vy: 0 });
    return;
  }
  pet.y = pet.on.top;
  if (pet.crack && now > pet.crack) {
    pet.crack = null;
    pet.el.classList.remove("in-egg", "cracking");
    pet.el.querySelector(".egg").remove();
    react(pet, "hatched");
    if (pet.greet) chirp(pet, pet.name);
  }
  // An idle pet takes a short walk now and then, and turns at an edge or at a friend.
  if (pet.crack || pet.once || state !== "idle" || still) return void (pet.walk = 0);
  if (pet.walk <= 0) {
    if (now > pet.rest) { pet.walk = 1 + Math.random() * 2; pet.dir = Math.random() < 0.5 ? -1 : 1; }
    return;
  }
  const next = pet.x + pet.dir * WALK * dt;
  const friend = pets.some((o) => o !== pet && o.on === pet.on && Math.abs(o.x - next) < 96 && Math.sign(o.x - pet.x) === pet.dir);
  if (friend || next < pet.on.left + 40 || next > pet.on.right - 40 || next !== clampX(next)) pet.dir *= -1;
  else pet.x = next;
  pet.walk -= dt;
  if (pet.walk <= 0) pet.rest = now + 4 + Math.random() * 8;
}

function drawPet(pet) {
  if (pet.once && now - pet.once.from >= pet.once.secs) pet.once = null;
  const [act, from] = pet.held ? ["picked-up", pet.since] : pet.once ? [pet.once.move, pet.once.from] : pet.walk > 0 ? ["walk", 0] : [state, pet.since];
  draw(pet.button, act, now - from);
  pet.button.style.transform = act === "walk" && pet.dir < 0 ? "scaleX(-1)" : "";
  pet.el.style.transform = `translate(${pet.x.toFixed(1)}px, ${pet.y.toFixed(1)}px)`;
  // A bubble near the edge moves in, so it is never cut off.
  if (!pet.bubble.hidden) pet.bubble.style.left = `${Math.max(pet.wide, Math.min(desktop.clientWidth - pet.wide, pet.x)) - pet.x}px`;
}

// ---------- what Claude is doing ----------

const stateButtons = STATES.map((s) => {
  const b = make("button", { type: "button", textContent: s.label });
  b.addEventListener("click", () => { story = []; setState(s.move); });
  return b;
});
$("states").append(...stateButtons);

const setWords = () => say(pets[0], STATES.find((s) => s.move === state)?.says ?? "");
function setState(next) {
  state = document.body.dataset.state = next;
  STATES.forEach((s, i) => stateButtons[i].setAttribute("aria-pressed", String(s.move === next)));
  // The news travels along the taskbar.
  pets.forEach((p, i) => { p.since = now + i * 0.09; p.once = p.crack ? p.once : null; });
  if (pets.length) setWords();
}

// The opening: Claude works for a moment, then waits until a pet is clicked.
let story = [{ at: 5.5, move: "wait" }];
function answer() {
  setState("success");
  story = [{ at: now + 3.2, move: "idle" }];
}

function setPlaying(on) {
  playing = on;
  pause.textContent = on ? "Pause" : "Play";
}
pause.addEventListener("click", () => setPlaying(!playing));

// ---------- /hatch ----------

$("prompt").hidden = false;
function run(text) {
  const c = readCommand(text, Math.random());
  if (c.error) return c.error;
  if (c.cmd === "release") {
    const pet = pets.findLast((p) => p !== pets[0] && (!c.name || p.name.toLowerCase() === c.name.toLowerCase()));
    if (!pet) return c.name ? `No pet here is called ${c.name.slice(0, 24)}.` : "Everyone else has gone. Hatch someone first.";
    release(pet);
    return `Released ${pet.name}.`;
  }
  if (!playing && !still) setPlaying(true);
  // Into the widest gap on the taskbar.
  const taken = [40, ...pets.filter((p) => !p.on || p.on === floor()).map((p) => p.x).sort((a, b) => a - b), desktop.clientWidth - 40];
  const gaps = taken.slice(1).map((x, i) => ({ size: x - taken[i], x: (x + taken[i]) / 2 }));
  const pet = hatch(c.who, c.name, gaps.reduce((a, b) => (b.size > a.size ? b : a)).x, { y: floor().top - 330 });
  pet.greet = true;
  return `Hatched ${c.name}.`;
}
$("prompt").addEventListener("submit", (e) => {
  e.preventDefault();
  $("answer").textContent = run($("command").value);
  $("command").select();
});

// ---------- three projects ----------

const rooms = [...$("rooms").querySelectorAll(".pet")].map((el) => {
  const room = { el, li: el.closest("li"), move: el.dataset.move, from: 0, back: null };
  el.addEventListener("click", () => {
    if (room.move === "wait") {
      Object.assign(room, { move: "success", from: now, back: { at: now + 3, move: "work" } });
      room.li.dataset.state = "success";
      room.li.lastElementChild.textContent = "Thanks, back to work";
      el.setAttribute("aria-label", `Pet ${who(el.dataset.who).name}`);
    } else if (!room.back) {
      room.back = { at: now + FRAMES / FPS.petted, move: room.move };
      Object.assign(room, { move: "petted", from: now });
    }
  });
  return room;
});

// ---------- the wall of characters ----------

const cast = $("cast"), wall = $("wall");
let broken = { move: "idle", from: 0 };
let chosen = 0;
const tiles = CAST.map((c, i) => {
  const pic = make("span", { className: "pet" });
  const b = make("button", { type: "button" }, pic, make("span", { textContent: c.name }));
  b.addEventListener("click", () => choose(i));
  wall.append(make("li", {}, b));
  return { pic, b };
});
function choose(i) {
  chosen = i;
  const c = CAST[i];
  tiles.forEach((t, n) => t.b.setAttribute("aria-pressed", String(n === i)));
  $("chosen-name").textContent = c.name;
  $("chosen-note").textContent = c.note;
  $("chosen-from").textContent = c.builtIn ? "Comes with the app." : "A free download in the app.";
  $("chosen-hatch").textContent = `Hatch ${c.name} on this page`;
}
choose(0);
$("chosen-hatch").addEventListener("click", () => {
  const command = `/hatch ${CAST[chosen].id}`;
  $("command").value = command;
  $("answer").textContent = run(command);
  desktop.scrollIntoView({ behavior: still ? "auto" : "smooth" });
});
const build = [["Break the build", "error"], ["Fix it", "success"], ["Let them sleep", "sleep"]].map(([label, act]) => {
  const b = make("button", { type: "button", className: "button", textContent: label });
  b.addEventListener("click", () => {
    broken = { move: act, from: now };
    cast.dataset.state = act;
    build.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
  });
  return b;
});
$("build").append(...build);

// ---------- the ones asleep at the end ----------

const sleepers = ["maple", "yuzu", "nimbus", "quilt", "bada"].map((id, i) => {
  const el = make("button", { type: "button", className: "pet" });
  el.setAttribute("aria-label", `Wake ${who(id).name}`);
  const s = { id, el, from: i * -0.7, awake: null };
  el.addEventListener("click", () => { s.awake = now; });
  $("sleepers").append(el);
  return s;
});

// Pictures load, and move, only when their part of the page is near.
const seen = new Set();
const near = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) { seen.delete(e.target); continue; }
    seen.add(e.target);
    if (e.target === $("rooms")) rooms.forEach((r) => dress(r.el, r.el.dataset.who));
    if (e.target === wall) tiles.forEach((t, i) => dress(t.pic, CAST[i].id, true));
    if (e.target === $("sleepers")) sleepers.forEach((s) => dress(s.el, s.id, true));
  }
}, { rootMargin: "300px" });
[desktop, $("rooms"), wall, $("sleepers")].forEach((el) => near.observe(el));

// ---------- the clock ----------

let last = 0;
function tick(ms) {
  const dt = Math.min(0.04, ms / 1000 - last);
  last = ms / 1000;
  if (playing || still) now += dt;
  if (seen.has(desktop)) {
    if (story[0] && now > story[0].at) setState(story.shift().move);
    // A pet in the hand still moves when the page is paused.
    for (const pet of pets) { move(pet, dt); drawPet(pet); }
  }
  if (seen.has($("rooms"))) for (const r of rooms) {
    if (r.back && now > r.back.at) {
      if (r.move === "success") { r.li.dataset.state = "work"; r.li.lastElementChild.textContent = "Running the tests"; }
      Object.assign(r, { move: r.back.move, from: now, back: null });
    }
    draw(r.el, r.move, now - r.from);
  }
  // The news spreads over the wall from the first character on.
  if (seen.has(wall)) tiles.forEach((t, i) => {
    const t0 = broken.from + (still ? 0 : i * 0.045), started = now >= t0;
    if (started) t.act = broken.move;
    draw(t.pic, t.act ?? "idle", started ? now - t0 : now + i * 0.37, true);
  });
  if (seen.has($("sleepers"))) for (const s of sleepers) {
    if (s.awake !== null && now - s.awake > 3) s.awake = null;
    draw(s.el, s.awake === null ? "sleep" : "idle", now - (s.awake ?? s.from), true);
  }
  requestAnimationFrame(tick);
}

await document.fonts.ready;
measure();
const resized = new ResizeObserver(() => {
  measure();
  for (const p of pets) {
    p.on &&= surfaces.find((s) => s.el === p.on.el) ?? null;
    p.x = clampX(p.x);
    if (p.on && (p.x < p.on.left || p.x > p.on.right)) p.on = null;
    if (p.y > floor().top) { p.y = floor().top; }
  }
});
resized.observe(desktop);
resized.observe($("prompt"));

// Mochi sits in the gap the first line of the headline leaves, or on that line where the gap is
// too small; the rest drop to their places.
const [first, second] = surfaces, small = desktop.clientWidth < 700, seat = small ? first : second;
const mochi = hatch("mochi", "Mochi", small ? first.right - 40 : clampX(Math.min(second.right - 40, Math.max(first.right + 70, (first.right + second.right) / 2))), { egg: false, y: still ? seat.top - 1 : -40 });
mochi.place = seat.el;
const box = surfaces.find((s) => s.el === $("prompt")), bar = floor();
const crowd = small ? [["slime", 0.2, bar], ["maple", 0.78, bar]] : [["slime", 0.14, bar], ["yuzu", 0.3, first], ["maple", 0.87, box], ["glitch", 0.44, bar], ["ember", 0.76, bar]];
crowd.forEach(([id, at, place], i) => {
  const pet = hatch(id, who(id).name, clampX(desktop.clientWidth * at), { egg: false, y: still ? place.top - 1 : -260 - i * 170 });
  pet.place = place.el;
});
setPlaying(playing);
setState("work");
requestAnimationFrame(tick);
