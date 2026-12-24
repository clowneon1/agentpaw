// Every moving thing on the page is a function of time: one clock draws the hero's session, the
// shelf and the viewer, so pausing or jumping never leaves them out of step.

const FRAMES = 8;
/** id, label, row, half and speed of each move, as in app/src/actions.ts (tests keep them equal). */
export const ACTIONS = [
  ["idle", "Idle", 0, 0, 4], ["fall-asleep", "Falls asleep", 0, 1, 5], ["sleep", "Sleep", 1, 0, 2], ["wake-up", "Wakes up", 1, 1, 8],
  ["think", "Thinking", 2, 0, 3], ["pop-in", "Pops in", 2, 1, 10], ["work", "Working", 3, 0, 8], ["bye", "Says bye", 3, 1, 6],
  ["wait", "Needs you", 4, 0, 4], ["petted", "Petted", 4, 1, 6], ["success", "Task finished", 5, 0, 8], ["tickled", "Tickled", 5, 1, 10],
  ["error", "Error", 6, 0, 4], ["picked-up", "Picked up", 6, 1, 4], ["walk", "Walks", 7, 0, 8], ["landing", "Landing", 7, 1, 10],
  ["hatched", "Just hatched", 8, 0, 5], ["notice", "Notices you", 8, 1, 8], ["reading", "Reading", 9, 0, 4], ["scratch", "Yawn and scratch", 9, 1, 8],
  ["searching", "Searching", 10, 0, 5], ["ball", "Plays with a ball", 10, 1, 8], ["focus", "Deep focus", 11, 0, 8], ["daydream", "Daydreams", 11, 1, 4],
  ["start-work", "Gets to work", 12, 0, 10], ["sneeze", "Sneeze", 12, 1, 10], ["phew", "Phew", 13, 0, 6], ["morning", "Morning stretch", 13, 1, 6],
  ["worried", "Worried", 14, 0, 4], ["sleepy-owl", "Sleepy owl", 14, 1, 3], ["proud", "Proud", 15, 0, 8], ["talk", "Talks", 15, 1, 8],
  ["celebrate", "Big celebration", 16, 0, 10], ["friend", "Waves at a friend", 16, 1, 8], ["comfort", "Comforts you", 17, 0, 5], ["love", "Love", 17, 1, 6],
];
const MOVE = Object.fromEntries(ACTIONS.map(([id, label, row, half, fps]) => [id, { label, row, half, fps }]));
/** Rows of the hero's larger sheet, 8 frames each. */
export const LARGE = ["idle", "sleep", "think", "work", "wait", "success", "error", "petted", "picked-up", "landing"];

/** The hero's session: what the terminal says, how long it lasts, and what Maple does. */
export const SESSION = [
  { move: "think", button: "Thinks", bubble: "Hmm, let me see", log: "Reading the failing test", secs: 4 },
  { move: "work", button: "Writes code", bubble: "Editing cart.ts", log: "Editing cart.ts", secs: 4.5 },
  { move: "error", button: "Hits an error", bubble: "Oh no", log: "Command failed", secs: 3.5 },
  { move: "wait", button: "Needs you", bubble: "Can I run the tests?", log: "Waiting for your answer", secs: 4.5 },
  { move: "success", button: "Finishes", bubble: "All done", log: "14 tests passed", secs: 4 },
  { move: "sleep", button: "Goes quiet", bubble: "", log: "Session ended", secs: 5 },
];
const TOTAL = SESSION.reduce((n, s) => n + s.secs, 0);

/** The step at a time, and how far into it we are. */
export function stepAt(t) {
  let left = ((t % TOTAL) + TOTAL) % TOTAL;
  for (const [i, s] of SESSION.entries()) {
    if (left < s.secs) return { i, into: left };
    left -= s.secs;
  }
  return { i: 0, into: 0 };
}
export const startOf = (i) => SESSION.slice(0, i).reduce((n, s) => n + s.secs, 0);

if (typeof document !== "undefined") start();

function start() {
  const $ = (id) => document.getElementById(id);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = (move, t) => (still ? 0 : Math.floor(t * MOVE[move].fps) % FRAMES);
  const press = (group, on) => { for (const b of group.children) b.setAttribute("aria-pressed", String(b === on)); };
  const button = (label, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => onClick(b));
    return b;
  };

  // ---------- hero ----------
  const maple = $("maple"), pet = $("hero-pet"), bubble = $("bubble"), pause = $("pause"), stage = $("stage");
  const lines = SESSION.map((s) => { const li = document.createElement("li"); li.textContent = s.log; $("log").append(li); return li; });
  const steps = SESSION.map((s, i) => button(s.button, () => { t = startOf(i); moment = null; shown = -1; }));
  $("steps").append(...steps);

  let t = 0, playing = !still, shown = -1, last = 0, now = 0;
  let moment = null; // something the visitor did: it plays over the session, which holds meanwhile
  const at = { x: 0, y: 0 };

  function setPlaying(on) {
    playing = on;
    pause.textContent = on ? "Pause" : "Play";
    pause.setAttribute("aria-pressed", String(!on));
  }
  setPlaying(playing);
  pause.addEventListener("click", () => setPlaying(!playing));
  const react = (move, secs) => { moment = { move, from: now, secs }; };

  function drawHero() {
    if (moment && now - moment.from > moment.secs) moment = null;
    const { i, into } = stepAt(t);
    const move = moment ? moment.move : SESSION[i].move;
    pet.style.backgroundPosition = `${(frame(move, moment ? now - moment.from : into) / 7) * 100}% ${(LARGE.indexOf(move) / 9) * 100}%`;
    const words = moment ? "" : SESSION[i].bubble;
    bubble.hidden = !words;
    // The bubble pops once, then stays dead still so it can be read.
    const u = still ? 1 : Math.min(1, into / 0.32), back = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
    bubble.style.transform = `scale(${back.toFixed(3)})`;
    if (shown === i) return;
    shown = i;
    bubble.textContent = words || SESSION[i].bubble;
    bubble.classList.toggle("wait", SESSION[i].move === "wait");
    lines.forEach((li, n) => { li.classList.toggle("on", n < i); li.classList.toggle("now", n === i); });
    press($("steps"), steps[i]);
  }

  // Click to pet, hold and drag to carry, as in the app.
  let grab = null;
  pet.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    grab = { x: e.clientX - at.x, y: e.clientY - at.y, sx: e.clientX, sy: e.clientY, moved: false };
    pet.setPointerCapture(e.pointerId);
  });
  pet.addEventListener("pointermove", (e) => {
    if (!grab) return;
    if (!grab.moved && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 6) return;
    if (!grab.moved) { grab.moved = true; pet.classList.add("held"); react("picked-up", Infinity); }
    const room = stage.getBoundingClientRect(), minX = -(room.width - maple.offsetWidth - 20), minY = -(room.height - pet.offsetHeight - 10);
    at.x = Math.max(minX, Math.min(20, e.clientX - grab.x));
    at.y = Math.max(minY, Math.min(0, e.clientY - grab.y));
    maple.style.transform = `translate(${at.x}px, ${at.y}px)`;
  });
  const drop = () => {
    if (grab?.moved) { react("landing", 0.8); suppress = true; }
    grab = null;
    pet.classList.remove("held");
  };
  let suppress = false; // the click that ends a drag is not a pat
  pet.addEventListener("pointerup", drop);
  pet.addEventListener("pointercancel", drop);
  pet.addEventListener("click", () => { if (suppress) suppress = false; else react("petted", 8 / MOVE.petted.fps); });

  // ---------- sheets ----------
  const sprites = [...document.querySelectorAll(".pet[data-pet]")];
  function drawSprite(el) {
    const m = MOVE[el.dataset.action];
    el.style.backgroundPosition = `${((m.half * FRAMES + frame(el.dataset.action, now - (el.from ?? 0))) / 15) * 100}% ${(m.row / 17) * 100}%`;
  }

  // ---------- viewer ----------
  const NOTES = {
    maple: "A round little red panda with a leaf on her head.",
    slime: "A sky-blue slime with a little star inside.",
    clad: "A boxy coral critter on four stubby legs.",
  };
  const view = $("viewer-pet"), names = $("characters");
  const describe = () => {
    const who = view.dataset.pet;
    $("character-note").textContent = NOTES[who];
    view.setAttribute("aria-label", `${names.querySelector(`[data-pet="${who}"]`).textContent}, ${MOVE[view.dataset.action].label.toLowerCase()}`);
  };
  for (const b of names.children) b.addEventListener("click", () => { view.dataset.pet = b.dataset.pet; press(names, b); describe(); });
  $("moves").append(...ACTIONS.map(([id, label]) => {
    const b = button(label, (self) => { view.dataset.action = id; view.from = now; press($("moves"), self); describe(); });
    b.setAttribute("aria-pressed", String(id === view.dataset.action));
    return b;
  }));
  describe();

  // ---------- the clock ----------
  function tick(ms) {
    const secs = ms / 1000, dt = Math.min(0.1, secs - last);
    last = secs;
    if (playing || moment) now += dt;
    if (playing && !moment) t += dt;
    drawHero();
    sprites.forEach(drawSprite);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
