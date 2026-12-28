// The page is a small desktop (playground.js) with the rest of the story below it. One clock draws
// everything.

import { CAST, FRAMES, readCommand, STATES } from "./cast.js";
import { draw, dress, FPS, make, still, who } from "./draw.js";
import { drawWorld, hatch, on, open, release, world } from "./playground.js";

const $ = (id) => document.getElementById(id);
const desktop = $("desktop"), pause = $("pause"), pets = world.pets;
let now = 0; // seconds on the page's clock, which stops on Pause
let playing = !still;

// ---------- what Claude is doing ----------

const stateButtons = STATES.map((s) => {
  const b = make("button", { type: "button", textContent: s.label });
  b.addEventListener("click", () => { story = []; setState(s.move); });
  return b;
});
$("states").append(...stateButtons);

function setState(next) {
  world.state = document.body.dataset.state = next;
  STATES.forEach((s, i) => stateButtons[i].setAttribute("aria-pressed", String(s.move === next)));
  for (const p of pets) if (!p.egg) p.once = null;
}

// The opening: Claude works for a moment, then waits until a pet is clicked.
let story = [{ at: 5.5, move: "wait" }];
on.answer = () => {
  setState("success");
  story = [{ at: now + 3.2, move: "idle" }];
};
on.won = () => {
  setState("success");
  story = [{ at: now + 4.2, move: "idle" }];
};

function setPlaying(value) {
  playing = value;
  pause.textContent = value ? "Pause" : "Play";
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
  hatch(c.who, c.name);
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
    if (e.target === $("rooms")) rooms.forEach((r) => dress(r.el, r.el.dataset.who, "large"));
    if (e.target === wall) tiles.forEach((t, i) => dress(t.pic, CAST[i].id, "small"));
    if (e.target === $("sleepers")) sleepers.forEach((s) => dress(s.el, s.id, "large"));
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
    if (playing || still) world.step(dt);
    drawWorld(); // paused too: a pet in the hand still moves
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
    draw(t.pic, t.act ?? "idle", started ? now - t0 : now + i * 0.37);
  });
  if (seen.has($("sleepers"))) for (const s of sleepers) {
    if (s.awake !== null && now - s.awake > 3) s.awake = null;
    draw(s.el, s.awake === null ? "sleep" : "idle", now - (s.awake ?? s.from));
  }
  requestAnimationFrame(tick);
}

await document.fonts.ready;
open();
setPlaying(playing);
setState("work");
requestAnimationFrame(tick);
