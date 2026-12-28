// The rules of the desktop's playground: falling, bouncing, the slingshot, the bounce pad and the
// stack of old code. It knows nothing of the page, so the tests can run it; playground.js draws it.

import { FRAMES, landing, MOVES } from "./cast.js";

export const GRAVITY = 2600, CEILING = 118; // px/s², and how high a pet's feet can go
const WALK = 46, FAST = 3100, FEET = 44; // FEET: from the pouch down to the feet of the pet in it
const FPS = Object.fromEntries(MOVES.map(([id, , , fps]) => [id, fps]));

/** The old code: [x, height, kind, label], in boxes from the middle of the stack. Bugs hide in it. */
export const STACK = [
  [-1.5, 0, "box", "old"], [-0.5, 0, "box", "TODO"], [0.5, 0, "box", "hack"], [1.5, 0, "box", "v2"],
  [-1, 1, "box", "temp"], [1, 1, "box", "copy"], [0, 1, "bug", ""], [0, 2, "plank", "do not touch"],
  [-0.6, 2.4, "bug", ""], [0.5, 2.4, "box", "final"], [0.5, 3.4, "bug", ""],
];
const SAYS = {
  hit: ["Refactored", "It was like that when I got here", "Works on my machine", "Bye, old code"],
  miss: ["I meant to do that", "So close", "Again, again", "The wind did it"],
  pad: ["Boing", "Wheee", "Again, again", "Too much bounce"],
  bumped: ["Hey", "Oof", "Watch it", "Incoming"],
  dizzy: ["Whoa", "Which way is up?", "I see stars"],
};
const any = (list) => list[Math.floor(Math.random() * list.length)];
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Where the toys go on a desktop `width` wide whose taskbar is at `bar`, with `free` px between the
 * bar and the text above it. `box` is the size of one box; a small change keeps the `old` one. */
export function layout(width, bar, free, old = 0) {
  const edge = Math.max(24, (width - 1240) / 2), wide = edge > 300, low = free <= 330;
  const fit = low ? 47 : Math.min(100, Math.round((free - 34) / 5.4)), box = Math.abs(fit - old) > 5 ? fit : old;
  const size = low ? 1 : box / 54, pull = 150 * size, game = width >= 1000 && free > 150;
  const sling = wide ? edge - 150 : low ? edge + 66 : Math.max(210, edge + 66);
  const stack = Math.min(width - 2.1 * box - 12, width - (wide ? edge - 120 : edge + 2.1 * box)), span = stack - sling, top = bar - free;
  return {
    width, bar, box, low, size, pull, game, sling, stack, power: FAST / pull, keys: game && !low,
    cup: { x: sling, y: bar - (low ? 86 : 124 * size) },
    pad: { x: sling + span * 0.38, wide: low ? 190 : 270 },
    caps: [[0.2, 0.42], [0.56, 0.2], [0.74, 0.36]].map(([x, y]) => ({ x: sling + span * x, y: top + free * y })),
    again: low ? { x: stack - 1.5 * box - 14, y: bar - 178 } : { x: stack, y: bar - 4.4 * box - 34 },
  };
}

/** `calm` is reduced motion. `on` hears about `say(pet, words)`, `press(ledge)`, `fixed()` and `won()`. */
export class World {
  constructor({ calm = false, on = {} } = {}) {
    Object.assign(this, { calm, on, now: 0, state: "work", pets: [], blocks: [], ledges: [], bugs: 0, throws: 0, moved: false, tug: null });
  }

  /** Takes a new layout; the stack is built again when it moved. */
  place(at) {
    const old = this.at;
    this.at = at;
    // Without a game there is no slingshot to sit in.
    if (!at.game && this.loaded()) this.loaded().slung = false;
    if (!old || old.width !== at.width || old.bar !== at.bar || old.box !== at.box) this.stack();
  }
  /** Takes what can be stood on: [{ id, el, left, right, top }]. Pets whose ledge is gone fall. */
  setLedges(list) {
    this.ledges = list;
    for (const p of this.pets) {
      p.x = this.clampX(p.x);
      p.on &&= this.ledge(p.on.id) ?? null;
      if (p.on && (p.x < p.on.left || p.x > p.on.right)) p.on = null;
      if (p.y > this.at.bar) p.y = this.at.bar;
    }
  }
  ledge(id) { return this.ledges.find((l) => l.id === id); }
  clampX(x) { return within(x, 50, this.at.width - 50); }
  overPad(x) { const pad = this.at.game && this.ledge("pad"); return pad && x > pad.left - 70 && x < pad.right + 70 ? pad : null; }
  loaded() { return this.pets.find((p) => p.slung); }

  // ---------- the old code ----------
  stack() {
    const { stack, bar, box } = this.at;
    this.blocks = STACK.map(([x, y, kind]) => ({
      kind, x: stack + x * box, y: bar - y * box, w: kind === "plank" ? box * 3 : kind === "bug" ? box * 0.8 : box - 2, h: kind === "plank" ? box * 0.4 : kind === "bug" ? box * 0.72 : box,
      vx: 0, vy: 0, turn: 0, spin: 0, loose: false, gone: false, hit: 0,
    }));
    Object.assign(this, { bugs: 3, moved: false });
    this.on.fixed?.();
  }
  fix(bug) {
    if (bug.gone) return;
    bug.gone = this.hitSome = this.moved = true;
    this.bugs--;
    this.on.fixed?.();
    if (!this.bugs) this.on.won?.();
  }
  knock(b, vx, vy) {
    if (b.kind === "bug") return this.fix(b);
    Object.assign(b, { loose: true, vx: b.vx + vx, vy: b.vy + vy, spin: (Math.random() - 0.5) * 500 + vx * 0.4 });
    if (!this.moved) { this.moved = true; this.on.fixed?.(); }
  }
  settle(b) {
    const step = b.kind === "plank" ? 180 : 90;
    Object.assign(b, { loose: false, vx: 0, vy: 0, spin: 0, turn: Math.round(b.turn / step) * step });
  }
  moveBlocks(dt) {
    const { bar, width } = this.at, live = this.blocks.filter((b) => !b.gone), over = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 3;
    for (const b of live) {
      if (!b.loose) {
        if (b.y >= bar - 1) continue;
        // Falls when nothing under it holds its middle.
        const under = live.filter((o) => o !== b && !o.loose && Math.abs(o.y - o.h - b.y) < 4 && over(o, b));
        if (!under.length || Math.min(...under.map((o) => o.x - o.w / 2)) > b.x || Math.max(...under.map((o) => o.x + o.w / 2)) < b.x) Object.assign(b, { loose: true, vx: (Math.random() - 0.5) * 90, spin: (Math.random() - 0.5) * 160 });
        continue;
      }
      const was = b.y;
      b.vy = Math.min(1700, b.vy + GRAVITY * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      if (b.x < b.w / 2 || b.x > width - b.w / 2) { b.x = within(b.x, b.w / 2, width - b.w / 2); b.vx *= -0.4; }
      for (const o of live) {
        if (o === b || o.loose || !over(o, b)) continue;
        const top = o.y - o.h;
        if (b.vy > 0 && was <= top + 6 && b.y >= top) {
          if (b.kind === "bug" || o.kind === "bug") { this.fix(b.kind === "bug" ? b : o); continue; }
          b.y = top;
          b.vy = b.vy > 260 ? -b.vy * 0.2 : 0;
          b.vx *= 0.7;
          if (Math.abs(b.vx) < 40 && !b.vy) this.settle(b);
        } else if (b.y > top + 8 && b.y - b.h < o.y - 4 && Math.abs(b.vx) > 170) { this.knock(o, b.vx * 0.6, -90); b.vx *= 0.5; }
      }
      if (b.y >= bar) {
        if (b.kind === "bug" && b.vy > 120) { this.fix(b); continue; }
        b.y = bar;
        b.vy = b.vy > 220 ? -b.vy * 0.3 : 0;
        b.vx *= 0.72;
        b.spin *= 0.4;
        if (Math.abs(b.vx) < 24 && !b.vy) this.settle(b);
      }
    }
    // Boxes that came to rest inside each other slide apart.
    if (!this.moved) return;
    const low = live.filter((b) => !b.loose && b.y >= bar - 1);
    for (const a of low) for (const b of low) {
      const gap = (a.w + b.w) / 2 - (b.x - a.x);
      if (a !== b && a.x <= b.x && gap > 1 && gap < 200) { a.x -= gap * 0.08; b.x += gap * 0.08; }
    }
  }

  // ---------- pets ----------
  /** Adds a pet. `start` is [ledge, share of its width] or ["sling"]; without one it comes in an egg. */
  add(pet, start) {
    const p = Object.assign(pet, { x: 0, y: -60, vx: 0, vy: 0, on: null, dir: 1, walk: 0, rest: this.now + 3 + Math.random() * 6, once: null, noticed: 0, egg: "", crack: 0, held: "", place: "", slung: false, dizzy: 0 }, STILL);
    this.pets.push(p);
    if (!start) return Object.assign(p, { x: this.clampX(this.freeSpot(p)), y: this.at.bar - 330, egg: this.calm ? "" : "in" });
    if (start[0] === "sling" && this.at.game) return this.load(p);
    const l = this.ledge(start[0]) ?? this.ledge("bar"), pad = this.overPad(l.left + (l.right - l.left) * (start[1] ?? 0.6));
    p.x = this.clampX(l.left + (l.right - l.left) * (start[1] ?? 0.6));
    // Nobody starts over the pad.
    if (pad) {
      const left = pad.left - 74, right = pad.right + 74;
      p.x = right < l.right - 30 && (p.x - left > right - p.x || left < l.left + 30) ? right : Math.max(l.left + 30, left);
    }
    return Object.assign(p, this.calm ? { on: l, y: l.top } : { y: -60 - Math.random() * 300, place: l.id });
  }
  /** The roomiest spot on the bar that is not over the pad. */
  freeSpot(pet) {
    const { game, sling, stack, box, width } = this.at, lo = game ? sling + 150 : 70, hi = game ? stack - box * 2.6 : width - 70;
    const near = this.pets.filter((o) => o !== pet && (!o.on || o.on.id === "bar") && o.x > 60).map((o) => o.x);
    let best = lo, room = -1;
    for (let x = lo; x <= hi; x += 12) {
      const d = this.overPad(x) ? -1 : Math.min(x - lo + 60, hi - x + 60, ...near.map((n) => Math.abs(n - x)));
      if (d > room) { room = d; best = x; }
    }
    return best;
  }
  remove(pet) { this.pets.splice(this.pets.indexOf(pet), 1); }
  react(p, move, secs = FRAMES / FPS[move]) { p.once = { move, from: this.now, till: this.now + secs }; }
  say(p, words) { this.on.say?.(p, words); }

  // ---------- the slingshot ----------
  load(p) {
    const { cup } = this.at;
    return Object.assign(p, STILL, { slung: true, on: null, place: "", x: cup.x, y: cup.y + FEET, vx: 0, vy: 0, walk: 0 });
  }
  /** Pulls the loaded pet to a place, as far as the band goes. Below the bar the pull still counts. */
  pull(p, x, y) {
    const { cup, pull, bar } = this.at, dx = x - cup.x, dy = y - cup.y - FEET, f = Math.min(1, pull / (Math.hypot(dx, dy) || 1));
    Object.assign(p, { held: "sling", x: this.clampX(cup.x + dx * f), y: Math.min(bar, cup.y + FEET + dy * f), aim: [-dx * f, -dy * f] });
  }
  launch(p, dx, dy) {
    const { power } = this.at;
    Object.assign(p, STILL, { slung: false, held: "", flying: true, fresh: true, dizzy: 0, on: null, vx: dx * power, vy: dy * power, spin: dx * power * 0.4 });
    this.hitSome = false;
    this.throws++;
    this.say(p, "Wheee");
  }
  letGo(p) {
    p.held = "";
    if (Math.hypot(...p.aim) > 26) this.launch(p, ...p.aim);
  }
  /** Lets go of a carried pet: into an empty slingshot when over it, or dropped or thrown. */
  drop(p, vx, vy) {
    const { cup, size, game } = this.at;
    p.held = "";
    if (game && !this.loaded() && Math.hypot(p.x - cup.x, p.y - FEET - cup.y) < 90 * size) return this.load(p);
    return Object.assign(p, { vx: within(vx, -1400, 1400), vy: within(vy, -1500, 900) });
  }
  carry(p, x, y) { Object.assign(p, STILL, { held: "hand", on: null, walk: 0, once: null, dizzy: 0, place: "", x: this.clampX(x), y: within(y, 60, this.at.bar) }); }

  // ---------- moving ----------
  /** A hard knock. Enough of them and the pet lands dizzy. */
  bang(p, speed) {
    p.fresh = false;
    if (Math.abs(speed) > 420) p.bangs++;
  }
  press(l) { if (l.id === "pad" || l.id.startsWith("key")) this.on.press?.(l); }

  /** The pad is a mirror that leans towards the side that is hit, so where and how a pet lands
   * decides where it goes. */
  bounce(p, pad) {
    const off = within((p.x - (pad.left + pad.right) / 2) / ((pad.right - pad.left) / 2), -1, 1), lean = off * 0.42, nx = Math.sin(lean), ny = -Math.cos(lean);
    const hit = Math.hypot(p.vx, p.vy), dot = p.vx * nx + p.vy * ny, up = Math.min(-0.45, (p.vy - 2 * dot * ny) / hit), side = Math.sign(p.vx - 2 * dot * nx) * Math.sqrt(1 - up * up);
    const speed = Math.min(4200, Math.max(hit * 1.3, Math.sqrt(2 * GRAVITY * Math.max(0, pad.top - CEILING)) * 1.45));
    Object.assign(p, { wild: true, flying: false, place: "", y: pad.top, vx: side * speed, vy: up * speed, spin: within(p.spin * 0.7 + side * speed * 0.4 + off * 260, -1100, 1100) });
    this.bang(p, speed);
    this.press(pad);
    this.say(p, any(SAYS.pad));
  }

  fly(p, dt) {
    const was = p.y, tumbling = p.wild || p.flying, bouncy = p.wild || (p.flying && !p.fresh);
    p.vy = Math.min(1900, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;
    p.x += p.vx * dt;
    if (tumbling) { p.turn += p.spin * dt; p.air += dt; }
    if (p.vy < 0 && p.y < CEILING && was >= CEILING) { p.y = CEILING; this.bang(p, p.vy); p.vy *= -0.7; }
    if (p.x !== this.clampX(p.x)) { p.x = this.clampX(p.x); this.bang(p, p.vx); p.vx *= -0.78; p.spin *= -0.8; }
    if (this.at.game && !p.egg && Math.hypot(p.vx, p.vy) > 160) for (const b of this.blocks) {
      if (b.gone || this.now < b.hit || Math.abs(b.x - p.x) > b.w / 2 + 38 || b.y - b.h > p.y - 6 || b.y < p.y - 88) continue;
      b.hit = this.now + 0.25;
      this.bang(p, 999);
      this.knock(b, p.vx * 0.62, p.vy * 0.3 - 160 - Math.random() * 160);
      if (b.kind !== "bug") { p.vx *= 0.84; p.vy *= 0.86; }
    }
    if (p.vy <= 0) return;
    // A shot passes the keys and the button over the stack until it has hit something.
    const open = this.ledges.filter((l) => (p.place ? l.id === p.place : !(p.flying && p.fresh) || !(l.id === "again" || l.id.startsWith("key"))));
    const under = landing(open, p.x, was, p.y) ?? (p.y >= this.at.bar ? this.ledge("bar") : null);
    if (!under) return;
    if (under.id === "pad" && !p.egg && p.vy > 260 && p.air < 9) return this.bounce(p, under);
    this.press(under);
    if (bouncy && p.vy > 620 && p.air < 9) {
      this.bang(p, p.vy);
      return void Object.assign(p, { y: under.top, vx: p.vx * 0.86, vy: p.vy * -0.52, spin: p.spin * 0.6 + p.vx * 0.17 });
    }
    if (p.egg) { p.egg = "open"; p.crack = this.now + 1.1; } else if (p.vy > 500) this.react(p, "landing");
    if (p.bangs >= 4) { p.dizzy = this.now + 1.7; p.once = null; this.say(p, any(SAYS.dizzy)); } else if (p.flying) this.say(p, any(this.hitSome ? SAYS.hit : SAYS.miss));
    Object.assign(p, STILL, { place: "", on: under, y: under.top, vx: 0, vy: 0 });
  }

  move(p, dt) {
    const { cup, game, sling, stack, box } = this.at;
    if (p.held) return;
    if (p.slung) {
      const k = Math.min(1, dt * 18);
      p.x += (cup.x - p.x) * k;
      p.y += (cup.y + FEET - p.y) * k;
      return;
    }
    if (!p.on) return this.fly(p, dt);
    p.y = p.on.top;
    if (p.crack && this.now > p.crack) { p.crack = 0; p.egg = ""; this.react(p, "hatched"); this.say(p, p.name); }
    // An idle pet takes a short walk now and then, and turns at an edge or at a friend.
    if (p.egg || p.once || p.dizzy > this.now || this.state !== "idle" || this.calm) return void (p.walk = 0);
    if (p.walk <= 0) {
      if (this.now > p.rest) { p.walk = 1 + Math.random() * 2; p.dir = Math.random() < 0.5 ? -1 : 1; }
      return;
    }
    const yard = p.on.id === "bar" && game, lo = yard ? sling + 90 : p.on.left + 40, hi = yard ? stack - box * 2.6 : p.on.right - 40, x = p.x + p.dir * WALK * dt;
    const friend = this.pets.some((o) => o !== p && o.on === p.on && Math.abs(o.x - x) < 96 && Math.sign(o.x - p.x) === p.dir);
    if (friend || (x < lo && p.dir < 0) || (x > hi && p.dir > 0)) p.dir *= -1; else p.x = x;
    p.walk -= dt;
    if (p.walk <= 0) p.rest = this.now + 4 + Math.random() * 8;
  }

  /** A pet flying off the slingshot or the pad knocks into the others. */
  crash() {
    const out = (p) => p.egg || p.held || p.place, tumbling = (p) => p.flying || p.wild;
    for (const [i, a] of this.pets.entries()) for (const b of this.pets.slice(i + 1)) {
      if (out(a) || out(b) || !(tumbling(a) || tumbling(b))) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (d > 86 || speed < 220) continue;
      for (const [p, side] of [[a, -1], [b, 1]]) {
        if (p.slung) continue; // it stays in the slingshot, and the other bounces off
        const push = speed * (a.slung || b.slung ? 1.7 : 0.92) * side;
        p.vx += push * nx;
        p.vy += push * ny;
        if (p.on) {
          Object.assign(p, STILL, { on: null, walk: 0, once: null, dizzy: 0, vy: Math.min(p.vy, -380) });
          this.say(p, any(SAYS.bumped));
        }
        if (!p.flying) p.wild = true;
        p.spin = within(p.spin * 0.5 + p.vx * 0.5, -1100, 1100);
        this.bang(p, speed);
      }
    }
  }

  /** Moves everything on by `dt` seconds, in two halves so nothing fast slips through a box. */
  step(dt) {
    for (let i = 0; i < 2; i++) {
      this.now += dt / 2;
      for (const p of this.pets) this.move(p, dt / 2);
      this.crash();
      if (this.at.game) this.moveBlocks(dt / 2);
    }
    for (const p of this.pets) if (p.once && this.now >= p.once.till) p.once = null;
    // An empty band that was let go swings back.
    const g = this.tug;
    if (g && !g.held) {
      g.t += dt;
      const w = this.calm ? 0 : Math.exp(-g.t * 7) * Math.cos(g.t * 48);
      Object.assign(g, { x: g.fromX * w, y: g.fromY * w });
      if (g.t > 0.9) this.tug = null;
    }
  }

  /** The move a pet shows now. */
  act(p) {
    if (p.held === "hand") return "picked-up";
    if (p.flying || p.wild) return "success";
    if (p.held) return "notice";
    if (p.dizzy > this.now) return "error";
    return p.once?.move ?? (p.walk > 0 ? "walk" : this.state);
  }
}
/** A pet that is not tumbling. `wild` is bouncing about; `fresh` is a shot that has hit nothing yet. */
const STILL = { flying: false, fresh: false, wild: false, bangs: 0, air: 0, spin: 0, turn: 0 };
