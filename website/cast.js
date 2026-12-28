// The characters, their moves and the small commands of the page. No browser code, so the tests can load it.

/** [id, row, half, frames per second] on the app's sheets (app/src/actions.ts). The website's own
 * sheets hold these moves only, one per row in this order (tools/website/sprites.py). */
export const MOVES = [
  ["idle", 0, 0, 4],
  ["sleep", 1, 0, 2],
  ["think", 2, 0, 3],
  ["work", 3, 0, 8],
  ["wait", 4, 0, 4],
  ["success", 5, 0, 8],
  ["error", 6, 0, 4],
  ["petted", 4, 1, 6],
  ["picked-up", 6, 1, 4],
  ["walk", 7, 0, 8],
  ["landing", 7, 1, 10],
  ["hatched", 8, 0, 5],
  ["notice", 8, 1, 8],
];
/** The moves on the "-small" sheets. */
export const SMALL = ["idle", "sleep", "success", "error"];
/** Characters shown big have a sharper sheet of their own, with these moves only
 * (tools/website/large.mjs). */
export const LARGE = {
  spike: ["wait", "success", "work", "petted"],
  quackers: ["work", "petted"],
  puddle: ["sleep", "petted"],
  maple: ["sleep", "idle"],
  yuzu: ["sleep", "idle"],
  nimbus: ["sleep", "idle"],
  quilt: ["sleep", "idle"],
  bada: ["sleep", "idle"],
};
export const FRAMES = 8;

/** Every character: [id, name, what it is like, egg colour]. The first three come with the app. */
export const CAST = [
  ["mochi", "Mochi", "A chubby cat who stays calm about everything and does it all with their tail.", "#f3ae6c"],
  ["slime", "Slime", "A sky-blue slime with a little star inside.", "#7cc8f5"],
  ["clad", "Clad", "A boxy coral critter on four stubby legs.", "#e08562"],
  ["maple", "Maple", "A round little red panda with a leaf on her head.", "#e98048"],
  ["ember", "Ember", "A small dragon with a broken horn and a big temper. It breathes fire at bugs, never at you.", "#e2523f"],
  ["yuzu", "Yuzu", "A capybara who works from a hot tub. Errors cost it one drop of sweat, and never the orange on its head.", "#f2a33c"],
  ["wisp", "Wisp", "A ghost on the night shift: headphones on, lights off, not impressed.", "#b9b4e8"],
  ["puddle", "Puddle", "A bunny who has mostly melted onto your taskbar. When a build breaks, it melts completely.", "#f7c6d4"],
  ["quackers", "Quackers", "A rubber duck who listens to your bug and has doubts.", "#ffd34d"],
  ["glitch", "Glitch", "An old computer that woke up. Its whole mood is on the screen, blue ones included.", "#d9cfae"],
  ["lotl", "Lotl", "A soft pink axolotl. Its feathery gills lift when it is happy and droop when a build breaks.", "#ffa9c0"],
  ["spike", "Spike", "A grumpy cactus with a sign that says no. Finish the job and its flower opens.", "#7fb86a"],
  ["hana", "Hana", "A proud little oni with an iron club, kept for bugs only.", "#d9484f"],
  ["zero", "Zero", "A hacker of few words. The visor says the rest.", "#53e0c8"],
  ["tapi", "Tapi", "Brown sugar milk tea with a tiny pearl friend, who falls out when something goes wrong.", "#c99a6b"],
  ["bada", "Bada", "A small white cat with an extremely big face. When a build breaks, it comes closer and stares.", "#ffffff"],
  ["quilt", "Quilt", "A bear who will not leave the blanket. When a build breaks, only the eyes are left.", "#8fb3d9"],
  ["pippin", "Pippin", "A round chick with a leaf for an umbrella. It always expects rain. When a build breaks, it was right.", "#ffe27a"],
  ["berry", "Berry", "A hedgehog dressed as a strawberry. When a build breaks, a leaf falls off the disguise.", "#f0566a"],
  ["blub", "Blub", "A baby seal, mostly eyes. It needs a kind word. When a build breaks, it needs two.", "#c9d6e3"],
  ["nimbus", "Nimbus", "A sheep who is mostly cloud, asleep and slightly floating. When a build breaks, it rains.", "#dfe9fa"],
  ["socks", "Biscuit", "A puppy with floppy ears. They go up when you call, and hang when a build breaks.", "#d8a878"],
  ["genda", "Genda", "A baby elephant named after her marigold. When a build breaks, she hides behind it.", "#ffb52e"],
  ["pocket", "Pocket", "A hamster saving one seed for later. When a build breaks, he drops everything he had.", "#edc08a"],
].map(([id, name, note, egg], i) => ({ id, name, note, egg, builtIn: i < 3 }));

/** What Claude is doing: the button, and what the lead pet says. `move` is also the page's colour. */
export const STATES = [
  { move: "think", label: "Thinking", says: "Hmm, let me see" },
  { move: "work", label: "Writing code", says: "Editing cart.ts" },
  { move: "error", label: "Hitting an error", says: "Oh no" },
  { move: "wait", label: "Waiting for you", says: "Can I run the tests?" },
  { move: "success", label: "Finished", says: "All done" },
  { move: "sleep", label: "Asleep", says: "" },
];

/** Reads a command typed on the page, as the app does: `/hatch [character] [name]` or `/release [name]`.
 * `rand` is in [0, 1) and picks the character when none is given. */
export function readCommand(text, rand = 0) {
  const [word = "", who, ...rest] = text.trim().split(/\s+/);
  const cmd = word.toLowerCase().replace(/^\//, "");
  if (cmd === "release") return { cmd, name: [who, ...rest].filter(Boolean).join(" ") };
  if (cmd !== "hatch") return { error: "Try /hatch, a character and a name. For example: /hatch yuzu Rusty" };
  if (!who) {
    const pick = CAST[Math.floor(rand * CAST.length)];
    return { cmd, who: pick.id, name: pick.name };
  }
  const pick = CAST.find((c) => [c.id, c.name.toLowerCase()].includes(who.toLowerCase()));
  if (!pick) return { error: `No character is called ${who.slice(0, 24)}. Try ember, puddle or quackers.` };
  return { cmd, who: pick.id, name: rest.join(" ").slice(0, 24) || pick.name };
}

/** The surface a falling pet lands on: the highest one its feet pass between two heights, or null.
 * A surface is { left, right, top }. */
export function landing(surfaces, x, from, to) {
  let best = null;
  for (const s of surfaces) {
    if (x < s.left || x > s.right || s.top < from - 1 || s.top > to) continue;
    if (!best || s.top < best.top) best = s;
  }
  return best;
}
