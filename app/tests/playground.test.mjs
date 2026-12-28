// The rules of the website's playground (website/world.js), run without a page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CEILING, layout, STACK, World } from "../../website/world.js";

/** A desktop with the same things on it as the page. */
function desk({ width = 1440, bar = 1100, free = 480, ...options } = {}) {
  const w = new World(options), at = layout(width, bar, free);
  w.place(at);
  const flat = (id, x, wide, top) => ({ id, left: x - wide / 2, right: x + wide / 2, top });
  w.setLedges([
    { id: "one", left: 90, right: 750, top: 190 }, { id: "two", left: 90, right: 960, top: 330 },
    { id: "box", left: 745, right: 1330, top: 460 }, { id: "bar", left: 0, right: width, top: bar },
    ...(at.game ? [flat("pad", at.pad.x, at.pad.wide, bar - 46), flat("again", at.again.x, 200, at.again.y)] : []),
    ...(at.keys ? at.caps.map((c, i) => flat(`key${i + 1}`, c.x, 112, c.y)) : []),
  ]);
  return w;
}
const pet = (name) => ({ name });
/** Runs until `done`, or fails after `secs` of the page's time. */
function run(w, done, secs = 20) {
  for (let t = 0; t < secs; t += 1 / 60) { if (done()) return; w.step(1 / 60); }
  assert.fail("it never happened");
}
const at = (w, p, state) => Object.assign(p, { on: null, slung: false, vx: 0, vy: 0, wild: false, flying: false, fresh: false, bangs: 0, air: 0 }, state);

test("the stack stands until something hits it, and a small window has no game", () => {
  const w = desk();
  for (let i = 0; i < 300; i++) w.step(1 / 60);
  assert.ok(w.blocks.every((b) => !b.loose && !b.gone));
  assert.equal(w.bugs, STACK.filter(([, , kind]) => kind === "bug").length);
  assert.equal(layout(1440, 818, 200).keys, false, "no room for keys");
  assert.equal(layout(900, 1100, 480).game, false);
  const small = desk({ width: 390 }), p = small.add(pet("Slime"), ["sling"]);
  run(small, () => p.on);
  assert.equal(p.slung, false);
});

test("nobody starts or hatches over the pad", () => {
  const w = desk(), pad = w.ledge("pad");
  for (const share of [0.3, (pad.left + pad.right) / 2 / 1440, 0.88]) assert.equal(w.overPad(w.add(pet("a"), ["bar", share]).x), null);
  for (let i = 0; i < 6; i++) assert.equal(w.overPad(w.add(pet("egg")).x), null);
  const egg = w.pets.at(-1);
  assert.equal(egg.egg, "in");
  run(w, () => egg.on && !egg.egg, 4);
});

test("the slingshot throws away from the pull, fixes bugs, and stays empty afterwards", () => {
  const said = [];
  let won = 0;
  const w = desk({ on: { say: (p, words) => said.push(words), won: () => won++ } });
  const p = w.add(pet("Slime"), ["sling"]);
  assert.equal(w.loaded(), p);
  w.pull(p, w.at.cup.x - 4000, w.at.cup.y + 800);
  assert.ok(Math.hypot(...p.aim) <= w.at.pull + 1, "the band only goes so far");
  w.letGo(p);
  assert.ok(p.flying && p.vx > 1000 && p.vy < 0);
  run(w, () => p.on);
  assert.ok(w.moved && !w.loaded());
  for (let i = 0; i < 40 && w.bugs; i++) {
    w.load(p);
    w.pull(p, p.x - w.at.pull * (0.7 + 0.06 * (i % 5)), p.y + w.at.pull * (0.22 + 0.05 * (i % 4)));
    w.letGo(p);
    run(w, () => p.on);
  }
  assert.equal(w.bugs, 0);
  assert.equal(won, 1);
  assert.ok(said.includes("Wheee"));
  w.stack();
  assert.equal(w.bugs, 3);
});

test("a pet dropped on the empty slingshot sits in it, a full one takes no second", () => {
  const w = desk(), [a, b] = [w.add(pet("a"), ["box"]), w.add(pet("b"), ["box"])];
  for (const p of [a, b]) { w.carry(p, w.at.cup.x + 10, w.at.cup.y + 40); w.drop(p, 0, 0); }
  assert.ok(a.slung && !b.slung);
});

test("a shot passes the keys, but after a bounce a pet can sit on one", () => {
  for (const fresh of [true, false]) {
    const w = desk(), key = w.ledge("key1"), p = w.add(pet("a"), ["box"]);
    at(w, p, { place: "", x: (key.left + key.right) / 2, y: key.top - 60, vy: 100, flying: true, fresh });
    run(w, () => p.on);
    assert.equal(p.on.id, fresh ? "bar" : "key1");
  }
});

test("the pad sends a pet the way it was hit, and higher than it came", () => {
  const bounce = (off, vx) => {
    const w = desk(), pad = w.ledge("pad"), p = w.add(pet("a"), ["box"]);
    at(w, p, { place: "", x: (pad.left + pad.right) / 2 + (off * (pad.right - pad.left)) / 2, y: pad.top - 20, vx, vy: 900 });
    run(w, () => p.wild, 1);
    return p;
  };
  assert.ok(Math.abs(bounce(0, 0).vx) < 150);
  assert.ok(bounce(0.7, 0).vx > 500 && bounce(-0.7, 0).vx < -500);
  assert.ok(bounce(0, 700).vx > 500, "it keeps going the way it went");
  assert.ok(bounce(0, 0).vy < -2000);
});

test("enough bangs leave a pet dizzy for a moment, and nothing leaves the desktop", () => {
  const w = desk(), pad = w.ledge("pad"), p = w.add(pet("a"), ["box"]);
  let dizzy = false;
  for (let i = 0; i < 12 && !dizzy; i++) {
    at(w, p, { place: "", x: pad.right - 20 - i * 9, y: pad.top - 20, vx: 900 - i * 110, vy: 900 });
    run(w, () => { assert.ok(p.x >= 50 && p.x <= 1390 && p.y >= CEILING - 1 && p.y <= w.at.bar); return p.on; });
    dizzy = p.dizzy > w.now;
  }
  assert.ok(dizzy);
  assert.equal(w.act(p), "error");
  run(w, () => w.act(p) !== "error", 2);
});

test("a flying pet knocks another away and slows down", () => {
  const w = desk(), [a, b] = [w.add(pet("a"), ["box"]), w.add(pet("b"), ["box"])], bar = w.ledge("bar"), x = w.at.pad.x + 300;
  at(w, b, { place: "", on: bar, x, y: bar.top });
  at(w, a, { place: "", x: x - 260, y: bar.top - 70, vx: 1500, vy: -150, flying: true, fresh: true });
  run(w, () => !b.on, 1);
  assert.ok(b.vx > 400 && b.vy < 0, `the other one flies off: ${b.vx}, ${b.vy}`);
  assert.ok(a.vx < 1200, `it slows down: ${a.vx}`);
});

test("pets fall when what they stand on goes, and with reduced motion they start in place", () => {
  const w = desk({ calm: true }), p = w.add(pet("a"), ["box"]);
  assert.equal(p.on.id, "box");
  w.setLedges(w.ledges.filter((l) => l.id !== "box"));
  assert.equal(p.on, null);
  run(w, () => p.on);
  assert.equal(w.add(pet("b")).egg, "");
});
