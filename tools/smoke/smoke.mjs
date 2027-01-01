// Runs the parts of the release smoke checklist (docs/PRODUCTION-PLAN.md) that a script can
// check, against an installed build: the real app, its real windows, its real hook command.
//
//   node tools/smoke/smoke.mjs "<folder>/agentpaw.exe"      Node 22+
//
// The app gets its own data folder, so saved pets and settings are never touched. The one
// thing it changes on this machine is the Start with Windows entry, which it puts back.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const exe = process.argv[2] && path.resolve(process.argv[2]); // commands run from another folder
if (!exe || !fs.existsSync(exe)) {
  console.error('usage: node tools/smoke/smoke.mjs "<folder>/agentpaw.exe"');
  process.exit(2);
}
const BRIDGE = 48821, DEBUG = 9333; // its own port, so a running agentpaw is left alone
const home = fs.mkdtempSync(path.join(os.tmpdir(), "agentpaw-smoke-"));
const data = path.join(home, "agentpaw");
const env = { ...process.env, APPDATA: home, AGENTPAW_PORT: String(BRIDGE), WEBVIEW2_USER_DATA_FOLDER: path.join(home, "webview"), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEBUG}` };
delete env.CLAUDE_PROJECT_DIR;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
async function check(name, fn) {
  try {
    const note = await fn();
    results.push(true);
    console.log(`PASS  ${name}${note ? `  (${note})` : ""}`);
  } catch (e) {
    results.push(false);
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}
async function until(what, fn, ms = 10_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(150);
  }
  throw new Error(`${what}: not within ${ms / 1000} s (last: ${JSON.stringify(last)})`);
}
const must = (ok, why) => {
  if (!ok) throw new Error(why);
};

// ---------- the app ----------

let app;
const healthy = () => fetch(`http://127.0.0.1:${BRIDGE}/v1/health`).then((r) => r.ok, () => false);
async function start() {
  app = spawn(exe, [], { env, stdio: "ignore" });
  await until("bridge answers", healthy);
}
async function stop() {
  spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
  await until("bridge stops", async () => !(await healthy()));
}
const cli = (args, input) => spawnSync(exe, args, { env, input, cwd: home, encoding: "utf8" });
async function state(session) {
  const token = fs.readFileSync(path.join(data, "token"), "utf8").trim();
  const r = await fetch(`http://127.0.0.1:${BRIDGE}/v1/state`, { headers: { authorization: `Bearer ${token}` } });
  return (await r.json()).sessions[session];
}
const hook = (event, project, extra = {}) =>
  cli(["hook", "--source", "claude-code"], JSON.stringify({ hook_event_name: event, session_id: `s-${project}`, cwd: path.join(home, project), ...extra }));

// ---------- its windows, over the WebView2 debugging port ----------

async function pages() {
  const list = await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json(), () => []);
  return list.filter((t) => t.type === "page");
}
async function attach(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waiting.get(d.id)?.(d);
    waiting.delete(d.id);
  };
  const send = (method, params = {}) =>
    new Promise((ok) => {
      waiting.set(++id, ok);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    const bad = r.error ?? r.result.exceptionDetails;
    if (bad) throw new Error(bad.exception?.value ?? bad.exception?.description ?? bad.message ?? "page error");
    return r.result.result.value;
  };
  const invoke = (cmd, args = {}) => run(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
  const text = () => run("document.body.innerText");
  /** Clicks a button, tab or label by its text. */
  const press = (label) =>
    run(`(() => { const e = [...document.querySelectorAll("button,label")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)}));
      if (!e) throw "no control: " + ${JSON.stringify(label)}; if (e.disabled) throw "disabled: " + ${JSON.stringify(label)}; e.click(); return true; })()`);
  /** Types into a field the way React hears it. */
  const type = (selector, value) =>
    run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) throw "no field: " + ${JSON.stringify(selector)};
      Object.getOwnPropertyDescriptor(e.constructor.prototype, "value").set.call(e, ${JSON.stringify(value)});
      e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); return true; })()`);
  return { send, run, invoke, text, press, type };
}
/** The window whose page matches a test run inside it. */
async function windowWhere(what, test) {
  return until(what, async () => {
    for (const t of await pages()) {
      const p = await attach(t);
      if (await p.run(test).catch(() => false)) return p;
    }
  }, 60_000); // the first window can take long on a slow machine
}
const petWindow = (project) => windowWhere(`pet window for ${project}`, `window.__PET_PROJECT__ === ${JSON.stringify(project)} && !!document.querySelector(".pet-window")`);
const settingsWindow = () => windowWhere("settings window", `!!document.querySelector(".settings-tabs")`);
const runKey = () => spawnSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"], { encoding: "utf8" }).stdout.split(/\r?\n/).find((l) => /agentpaw/i.test(l));

// ---------- the checklist ----------

if (await healthy()) {
  console.error("Another smoke run is still going.");
  process.exit(2);
}

// An older version left a pet behind whose character no longer ships, and the same default.
fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, "placements.json"), JSON.stringify({ avatars: { old: "pixel-slime" } }));
fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ avatar: "fluffy-dog" }));

let pet, settings;
await check("1. starts with no pet window", async () => {
  await start();
  await sleep(1500);
  must((await pages()).length === 0, "a window opened");
});
await check("1b. characters that no longer ship are replaced", async () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(data, f), "utf8"));
  must(read("placements.json").avatars.old === "slime", "the pet was not moved to Slime");
  must(read("settings.json").avatar === "bundled", "the default was not moved to Mochi");
});
await check("2. a second copy exits by itself", async () => {
  const second = spawn(exe, [], { env, stdio: "ignore" });
  await until("second copy exits", () => second.exitCode !== null);
  must(await healthy(), "the first copy stopped");
});
await check("10a. work in a project without a pet opens nothing", async () => {
  hook("UserPromptSubmit", "web");
  must((await state("s-web")) === "think", `state is ${await state("s-web")}`);
  await sleep(1000);
  must((await pages()).length === 0, "a window opened");
});
await check("10b. the hatch command opens a pet as Mochi, with its sheet loaded", async () => {
  const r = cli(["hatch", "mochi", "Pip", "--project", "api"]);
  must(r.status === 0, `hatch failed: ${r.stderr}`);
  pet = await petWindow("api");
  await until("sprite shows", () => pet.run(`[...document.querySelectorAll("*")].some((e) => getComputedStyle(e).backgroundImage.includes("mochi.png"))`));
  must((await pet.run(`new Promise((r) => { const i = new Image(); i.onload = () => r(i.width + "x" + i.height); i.onerror = () => r("missing"); i.src = "/pets/mochi/mochi.png"; })`)) === "3072x3744", "sheet did not load");
});
await check("10b1. a pet with its own avatar never shows another character first", async () => {
  const dir = path.join(data, "avatars", "big-critter"); // a full sheet, like a download
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(fileURLToPath(new URL("../../app/public/pets/clad/clad.png", import.meta.url)), path.join(dir, "sheet.png"));
  fs.writeFileSync(path.join(dir, "pet.json"), JSON.stringify({ displayName: "Big Critter", spritesheetPath: "sheet.png", frameWidth: 192, frameHeight: 208, columns: 16, rows: 18 }));
  const r = cli(["hatch", "big-critter", "Bea", "--project", "flash"]);
  must(r.status === 0, `hatch failed: ${r.stderr}`);
  const page = await petWindow("flash");
  // Loads the page again, noting everything it draws, in order.
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__drawn = [];
    new MutationObserver(() => { for (const e of document.querySelectorAll(".pet-egg, [aria-label^='Pet: ']")) {
      const what = e.matches(".pet-egg, [aria-label='Pet: egg']") ? "egg" : e.style.backgroundImage.startsWith('url("blob:') ? "own" : e.style.backgroundImage;
      if (window.__drawn.at(-1) !== what) window.__drawn.push(what);
    } }).observe(document, { subtree: true, childList: true, attributes: true });` });
  const drawn = async () => {
    await page.send("Page.reload");
    return until("the pet shows", async () => { const d = await page.run("window.__drawn"); return d?.includes("own") && d; });
  };
  await until("the pet shows", () => page.run(`!!document.querySelector("[aria-label^='Pet: ']")`));
  const again = await drawn();
  must(String(again) === "own", `drew ${again}`);
  await page.run("localStorage.clear()"); // as if just hatched
  const hatched = await drawn();
  must(String(hatched) === "egg,own", `drew ${hatched}`);
  must(cli(["release", "flash"]).status === 0, "release failed");
  await until("window closes", async () => (await pages()).length === 1);
});
await check("10b2. Slime and Clad ship full sheets", async () => {
  for (const id of ["slime", "clad"])
    must((await pet.run(`new Promise((r) => { const i = new Image(); i.onload = () => r(i.width + "x" + i.height); i.onerror = () => r("missing"); i.src = "/pets/${id}/${id}.png"; })`)) === "3072x3744", `${id}: sheet did not load`);
});
await check("17. only the pet takes the mouse; clicks beside it reach what is behind", async () => {
  // The pet's window is moved under the mouse, so the mouse itself is left alone.
  const under = () => {
    const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(import.meta.dirname, "under-mouse.ps1")], { encoding: "utf8" });
    must(r.status === 0, `could not look under the mouse: ${r.stderr}`);
    return JSON.parse(r.stdout);
  };
  const size = await pet.run("devicePixelRatio");
  const takes = async (x, y) => {
    const { mouse } = under();
    await pet.invoke("plugin:window|set_position", { value: { Physical: { x: Math.round(mouse.x - x * size), y: Math.round(mouse.y - y * size) } } });
    await sleep(400);
    const now = under();
    // Someone is using the mouse: this look says nothing, so look again.
    if (now.mouse.x !== mouse.x || now.mouse.y !== mouse.y) return "the mouse moved";
    return now.pid === app.pid;
  };
  const expect = (what, x, y, want) => until(what, async () => { const got = await takes(x, y); if (got !== want) throw new Error(String(got)); return true; }, 20_000);
  await expect("the pet takes the mouse", 128, 145, true);
  for (const [x, y] of [[8, 248], [248, 8], [60, 60]]) await expect(`the empty spot ${x},${y} lets the mouse pass`, x, y, false);
  await expect("the pet takes the mouse again", 128, 145, true);
  // Out from under the real mouse, which would disturb the checks below.
  const { mouse } = under();
  await pet.invoke("plugin:window|set_position", { value: { Physical: { x: mouse.x < 640 ? 760 : 40, y: 40 } } });
});
await check("3. think, work, finished, then idle", async () => {
  hook("UserPromptSubmit", "api");
  must((await state("s-api")) === "think", "not thinking");
  hook("PreToolUse", "api", { tool_name: "Edit", tool_input: { file_path: "C:/secret/place/App.tsx" } });
  must((await state("s-api")) === "work", "not working");
  const text = await until("bubble names the file", async () => ((await pet.text()).includes("App.tsx") ? pet.text() : null));
  must(!text.includes("secret"), "the bubble shows the folder");
  hook("Stop", "api");
  must((await state("s-api")) === "success", "not finished");
  await until("idle again", async () => (await state("s-api")) === "idle");
  return text.replace(/\s+/g, " ").trim();
});
await check("4. a click while working: she reacts, and the bubble comes back after it", async () => {
  hook("PreToolUse", "api", { tool_name: "Bash", tool_input: { command: "x" } });
  await until("working", async () => /command/i.test(await pet.text()));
  const at = await pet.run(`(() => { const r = document.querySelector(".pet-cat").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.6]; })()`);
  const mouse = (type, more) => pet.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1, ...more });
  await mouse("mousePressed", { buttons: 1 });
  await mouse("mouseReleased");
  await until("petted animation", () => pet.run(`!!document.querySelector('[aria-label*="petted"]')`), 3000);
  must(!(await pet.run(`!!document.querySelector(".pet-bubble")`)), "the bubble is in the way");
  await until("the bubble is back", async () => /command/i.test(await pet.text()), 4000);
});
await check("4b. held, the pet is picked up until it is let go, whatever Claude does meanwhile", async () => {
  const label = () => pet.run(`document.querySelector('[aria-label^="Pet:"]')?.getAttribute("aria-label")`);
  await until("the petting ends", async () => (await label()) !== "Pet: petted");
  hook("UserPromptSubmit", "api");
  await until("thinking", async () => (await label()) === "Pet: think");
  const at = await pet.run(`(() => { const r = document.querySelector(".pet-cat").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.6]; })()`);
  const mouse = (type, more) => pet.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1, ...more });
  await mouse("mousePressed", { buttons: 1 });
  await until("picked up", async () => (await label()) === "Pet: picked-up", 2000);
  hook("PreToolUse", "api", { tool_name: "Bash", tool_input: { command: "x" } });
  await sleep(1200);
  must((await label()) === "Pet: picked-up", `put down early: ${await label()}`);
  const bubble = () => pet.run(`!!document.querySelector(".pet-bubble")`);
  must(!(await bubble()), "a bubble while she is carried");
  hook("Notification", "api");
  await until("an alert shows while she is carried", bubble, 3000);
  hook("PreToolUse", "api", { tool_name: "Bash", tool_input: { command: "x" } });
  await until("the alert is over", async () => !(await bubble()), 3000);
  await mouse("mouseReleased");
  await until("landing", async () => (await label()) === "Pet: landing", 1000);
  await until("back to work", async () => !/landing|picked-up|petted/.test(await label()), 3000);
  await until("the bubble is back", bubble, 2000);
  must((await state("s-api")) === "work", `state is ${await state("s-api")}`);
});
await check("4c. clicked far too much, she is worn out for a moment, then goes on", async () => {
  const label = () => pet.run(`document.querySelector('[aria-label^="Pet:"]')?.getAttribute("aria-label")`);
  const at = await pet.run(`(() => { const r = document.querySelector(".pet-cat").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.6]; })()`);
  const mouse = (type, more) => pet.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1, ...more });
  for (let i = 0; i < 20 && (await label()) !== "Pet: exhausted"; i++) {
    await mouse("mousePressed", { buttons: 1 });
    await mouse("mouseReleased");
    await sleep(80);
  }
  must((await label()) === "Pet: exhausted", `not worn out: ${await label()}`);
  await until("she goes on", async () => !/exhausted|picked-up/.test(await label()), 5000);
});
await check("4d. failed commands: she winces without an alert, and comforts you after the third", async () => {
  const label = () => pet.run(`document.querySelector('[aria-label^="Pet:"]')?.getAttribute("aria-label")`);
  for (const want of ["oops", "oops", "comfort"]) {
    hook("PostToolUseFailure", "api", { tool_name: "Bash", tool_input: { command: "x" }, error: "no" });
    await until(want, async () => (await label()) === `Pet: ${want}`, 3000);
    must(!(await pet.run(`!!document.querySelector(".pet-bubble-alert")`)), "an alert");
    await until(`${want} ends`, async () => (await label()) !== `Pet: ${want}`, 5000);
  }
  must((await state("s-api")) === "work", `state is ${await state("s-api")}`);
});
await check("18. a long menu scrolls inside the window", async () => {
  await pet.run(`document.querySelector(".pet-cat").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))`);
  await until("the menu opens", () => pet.run(`innerWidth > 300 && !!document.querySelector(".pet-menu")`));
  const r = await pet.run(`(() => { const m = document.querySelector(".pet-menu"); for (let i = 0; i < 12; i++) m.append(m.lastElementChild.cloneNode(true));
    m.scrollTop = 9999; const b = m.getBoundingClientRect(); const last = m.lastElementChild.getBoundingClientRect(); return { scrolled: m.scrollTop > 0, fits: b.bottom <= innerHeight, reached: last.bottom <= b.bottom }; })()`);
  await pet.run(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`);
  must(r.scrolled && r.fits && r.reached, JSON.stringify(r));
});
await check("23. the size slider: the menu stays under the mouse, the feet stay in place, and it is remembered", async () => {
  const look = () => pet.run(`(() => { const box = (q) => document.querySelector(q)?.getBoundingClientRect(); const r = box(".pet-cat [role=button]"), m = box(".pet-menu");
    return { w: innerWidth, h: innerHeight, pet: Math.round(r.width), feet: [screenX + r.x + r.width / 2, screenY + box(".pet-cat").bottom].map(Math.round), menu: m && [screenX + m.x, screenY + m.y].map(Math.round) }; })()`);
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
  const slide = async (to) => {
    await pet.run(`document.querySelector(".pet-cat").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))`);
    await until("the menu opens", () => pet.run(`innerWidth > 300 && !!document.querySelector(".size-slider")`));
    const start = await look();
    const at = await pet.run(`(() => { const r = document.querySelector(".size-slider").getBoundingClientRect(); return { x: r.x + 8 + (r.width - 16) * document.querySelector(".size-slider").getAttribute("aria-valuenow") / 150 - (r.width - 16) / 3, y: r.y + r.height / 2, w: r.width - 16 }; })()`);
    const mouse = (type, x, y) => pet.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await mouse("mousePressed", at.x, at.y);
    await pet.run(`document.querySelector(".size-slider").focus(); document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "${to}", bubbles: true, cancelable: true }))`);
    const during = await until("the slider's window", async () => { const l = await look(); return l.h >= 412 && near(l.menu, start.menu) && l; });
    must(near(during.feet, start.feet), `moved while sliding: ${JSON.stringify({ start, during })}`);
    await mouse("mouseReleased", at.x, at.y);
    await pet.run(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`);
    return until("the menu closes", async () => { const l = await look(); return !l.menu && l.w <= 400 && l; });
  };
  await pet.invoke("plugin:window|set_position", { value: { Logical: { x: 500, y: 420 } } });
  await sleep(300);
  const before = await look();
  await slide("End");
  const big = await until("the largest pet", async () => { const l = await look(); return l.w === 400 && l.h === 412 && l; });
  must(big.pet > 270 && near(big.feet, before.feet), JSON.stringify({ before, big }));
  must(Object.values(JSON.parse(fs.readFileSync(path.join(data, "placements.json"), "utf8")).sizes).includes(200), "not saved");
  await slide("Home");
  const small = await until("the smallest pet", async () => { const l = await look(); return l.w === 256 && l.h === 178 && l; });
  must(small.pet < 80 && near(small.feet, before.feet), JSON.stringify({ before, small }));
  await pet.invoke("set_pet_size", { project: await pet.run("window.__PET_PROJECT__"), percent: 100, feet: [128, 128] });
  await until("the normal size again", async () => (await look()).h === 256);
  // Closed at once, while the window is still making room for the slider.
  for (let i = 0; i < 3; i++) {
    const was = await look();
    await pet.run(`document.querySelector(".pet-cat").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))`);
    await until("the menu opens", () => pet.run(`innerWidth > 300 && !!document.querySelector(".size-slider")`));
    await pet.run(`(() => { const key = (at, key) => at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); key(document.querySelector(".size-slider"), "End"); setTimeout(() => key(window, "Escape"), 0); })()`);
    await sleep(700);
    const now = await look();
    must(!now.menu && now.w === 400 && now.h === 412 && near(now.feet, was.feet), `closed at once: ${JSON.stringify({ was, now })}`);
    await pet.invoke("set_pet_size", { project: await pet.run("window.__PET_PROJECT__"), percent: 100, feet: [200, 362] });
    await until("the normal size again", async () => (await look()).h === 256);
  }
  return `${before.pet} to ${big.pet} and ${small.pet} px`;
});
await check("10c. Settings offers the active project, and hatches it", async () => {
  await pet.invoke("open_settings");
  settings = await settingsWindow();
  await until("web is offered", async () => (await settings.text()).includes("Active now"));
  await settings.press("web");
  await settings.type(".avatar-side select", "slime"); // not saved: "Same as above" must still mean it
  await settings.type('.hatch-fields input', "Mochi");
  await settings.press("Hatch");
  await petWindow("web");
  await until("listed", () => settings.run(`[...document.querySelectorAll("input.pet-name")].some((i) => i.value === "Mochi")`));
  must((await settings.invoke("list_pets")).find((p) => p.project === "web").avatar === "slime", "Same as above gave the default character");
  await settings.press("Revert");
});
await check("10f. /hatch where there is a pet finds it, and a refusal is an answer, not a failure", async () => {
  const claude = (typed) => cli(["hatch", "--dir", path.join(home, "api"), "--claude", typed]);
  const again = claude("");
  must(again.status === 0 && again.stdout.includes("already has a pet: Pip"), again.stdout + again.stderr);
  const unknown = claude("dragon");
  must(unknown.status === 0 && unknown.stdout.includes("no avatar called"), unknown.stdout + unknown.stderr);
});
await check("10d. a project folder works, and a second pet for it is refused", async () => {
  must((await settings.invoke("hatch_pet", { project: "D:\\work\\docs", name: null, avatar: "slime" })) === "docs", "wrong project name");
  await petWindow("docs");
  const why = await settings.invoke("hatch_pet", { project: "docs", name: null, avatar: null }).then(() => null, (e) => e.message);
  must(why?.includes("already has a pet"), `not refused: ${why}`);
  return why;
});
await check("19. Poses lists every action, and previews one that isn't a state", async () => {
  await settings.press("Poses");
  await until("all 36 actions", async () => (await settings.run(`document.querySelectorAll(".state-item").length`)) === 36);
  await settings.press("Picked up");
  await until("its preview", async () => (await settings.run(`document.querySelector(".pose-stage .label").textContent`)) === "Picked up");
});
await check("5 and 7. a changed timing saves and applies without a restart", async () => {
  await settings.press("Timings");
  await settings.type("#t-idleSleepSecs", "10");
  await settings.press("Save");
  await until("saved", async () => (await settings.text()).includes("Saved."));
  must(JSON.parse(fs.readFileSync(path.join(data, "settings.json"), "utf8")).timings.idleSleepSecs === 10, "not in settings.json");
  hook("Stop", "api");
  await until("sleeps after about 10 s", async () => (await state("s-api")) === "sleep", 20_000);
});
await check("16. the theme reaches every window, follows Windows, and the pet stays see-through", async () => {
  const theme = (p) => p.run("document.documentElement.dataset.theme");
  const clear = () => pet.run(`[document.documentElement, document.body, document.querySelector(".pet-window")].every((e) => getComputedStyle(e).backgroundColor === "rgba(0, 0, 0, 0)" && getComputedStyle(e).colorScheme === "normal")`);
  await settings.press("General");
  for (const choice of ["navy", "charcoal", "plum", "cocoa", "pine", "dark", "light"]) {
    await settings.type("#theme", choice);
    await settings.press("Save");
    await until("saved", async () => (await settings.text()).includes("Saved."));
    await until(`${choice} in the pet window`, async () => (await theme(pet)) === choice);
    must((await theme(settings)) === choice, `Settings is not ${choice}`);
    must(await clear(), `the pet window has a background in ${choice}`);
  }
  await settings.type("#theme", "system");
  await settings.press("Save");
  for (const choice of ["dark", "light"]) {
    await pet.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: choice }] });
    await until(`system ${choice} in the pet window`, async () => (await theme(pet)) === choice);
  }
  await pet.send("Emulation.setEmulatedMedia", { features: [] });
});
await check("20. sounds: none at first, then one when Claude needs you, without a click in the window", async () => {
  await pet.run(`(() => { window.__tones = []; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__tones.push(this.context); return start.apply(this, a); }; return true; })()`);
  const ask = () => hook("Notification", "api", { notification_type: "permission_prompt", message: "Claude needs your permission to use Bash" });
  ask();
  await until("waiting", async () => (await state("s-api")) === "wait");
  await sleep(500);
  must((await pet.run("window.__tones.length")) === 0, "a sound while sound is off");
  hook("UserPromptSubmit", "api");
  await settings.press("Sounds");
  await settings.run(`document.querySelector("#sound-on").click()`);
  await settings.type("#sound-volume", "5");
  await settings.press("Save");
  await until("saved", async () => (await settings.text()).includes("Saved."));
  ask();
  await until("two tones, really playing", () => pet.run(`window.__tones.length === 2 && window.__tones[0].state === "running"`), 5000);
  await settings.run(`document.querySelector("#sound-on").click()`);
  await settings.press("Save");
  await until("saved again", async () => (await settings.text()).includes("Saved."));
  hook("UserPromptSubmit", "api");
});
await check("6. a bad sheet is refused with a reason; a good one is saved and used", async () => {
  const tiny = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const args = { id: null, name: "Smoke", description: "", reference: null };
  const why = await settings.invoke("save_character", { ...args, sheet: tiny }).then(() => null, (e) => e.message);
  must(why, "a 1x1 picture was accepted");
  const saved = await settings.run(`(async () => { const b = new Uint8Array(await (await fetch("/pets/clad/clad.png")).arrayBuffer()); let s = ""; for (const x of b) s += String.fromCharCode(x);
    return window.__TAURI_INTERNALS__.invoke("save_character", { ...${JSON.stringify(args)}, sheet: btoa(s) }); })()`);
  await settings.invoke("set_pet_avatar", { project: "web", avatar: saved.id });
  must((await settings.invoke("list_pets")).find((p) => p.project === "web").avatar === saved.id, "not applied");
  return why;
});
await check("9. hooks: eight in the preview, installed with a backup, and the installed command works", async () => {
  const folder = path.join(home, "hooked"), file = path.join(folder, ".claude", "settings.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ model: "keep-me" }));
  const plan = await settings.invoke("hooks_preview", { scope: "project", folder, remove: false });
  must(plan.events.length === 8, `${plan.events.length} events`);
  must(!JSON.parse(fs.readFileSync(file, "utf8")).hooks, "the preview wrote to the file");
  const done = await settings.invoke("hooks_apply", { scope: "project", folder, remove: false });
  must(done.backup && fs.existsSync(done.backup), "no backup");
  const now = JSON.parse(fs.readFileSync(file, "utf8"));
  must(now.model === "keep-me", "other settings were lost");
  const command = now.hooks.UserPromptSubmit[0].hooks[0].command;
  must(!/node/i.test(command), `needs Node: ${command}`);
  // Claude Code runs hook commands through a shell.
  execFileSync(command, { shell: true, env, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "hooked", cwd: folder }) });
  must((await state("hooked")) === "think", "the installed command did not reach the pet");
  // The commands come with the hooks. Claude Code runs the line after "!".
  must(plan.commands.join() === "hatch,release", `commands: ${plan.commands}`);
  const release = path.join(folder, ".claude", "commands", "release.md");
  must(fs.readFileSync(release, "utf8").includes(path.basename(exe)), "no /release command");
  await settings.invoke("hooks_apply", { scope: "project", folder, remove: true });
  must(!fs.existsSync(release), "/release left behind");
  must(!fs.readFileSync(file, "utf8").includes("agentpaw"), "hooks left behind");
});
await check("13. Start with Windows adds and removes its entry", async () => {
  // Put back as it was, not turned on again: that would point it at the copy under test.
  const before = runKey()?.split("REG_SZ")[1].trim();
  const KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  try {
    await settings.invoke("set_autostart", { enabled: true });
    must(runKey()?.includes(path.basename(exe)), "no Run entry");
    await settings.invoke("set_autostart", { enabled: false });
    must(!runKey(), "the Run entry stayed");
  } finally {
    if (before) execFileSync("reg", ["add", KEY, "/v", "agentpaw", "/t", "REG_SZ", "/d", before, "/f"], { stdio: "ignore" });
  }
});
await check("14. Windows animation effects off: no movement drawn by the app", async () => {
  await pet.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await sleep(300);
  const moving = await pet.run(`document.getAnimations().filter((a) => a.playState === "running" && a.effect.getComputedTiming().duration > 1).map((a) => a.animationName)`);
  await pet.send("Emulation.setEmulatedMedia", { features: [] });
  must(moving.length === 0, `still moving: ${moving.join(", ")}`);
});
await check("15. About shows the version and who made it", async () => {
  await settings.press("About");
  must((await settings.run(`document.querySelector(".about-credit a")?.href`)) === "https://github.com/clowneon1", "no link to the author");
  return until("version", async () => (await settings.text()).match(/agentpaw \d+\.\d+\.\d+/)?.[0]);
});
await check("22. About asks GitHub for the newest version, and links its notes", async () => {
  await settings.press("About");
  const said = await until("an answer", async () => (await settings.text()).match(/You're on the latest version|Version \d+\.\d+\.\d+ is here/)?.[0], 40_000);
  must((await settings.text()).includes("Release notes"), "no release notes button");
  const list = () => settings.run(`document.querySelector(".whats-new")?.open`);
  const was = await list();
  await settings.run(`document.querySelector(".whats-new summary").click()`);
  must(typeof was === "boolean" && (await list()) === !was, "What's new does not fold");
  return said;
});
await check("25. a dot on About for a newer version, and on Hooks for a new hook, as soon as Settings opens", async () => {
  const dots = () => settings.run(`[...document.querySelectorAll(".update-dot")].map((d) => d.parentElement.getAttribute("aria-label")).join()`);
  const reopen = async (newer, outdated) => {
    const answers = {
      update_check: { version: newer ? "99.0.0" : "0.0.1", newer, notes: "https://github.com/clowneon1/agentpaw/releases", body: "- **New.** Thing.", bytes: 1 },
      hooks_preview: { path: "x", events: [], commands: [], taken: [], changed: false, backup: null, outdated },
    };
    const { result } = await settings.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `{ const real = window.fetch, answers = ${JSON.stringify(answers)}; window.__asked = new Set(); window.fetch = (url, ...rest) => {
        const what = Object.keys(answers).find((k) => String(url?.url ?? url).includes(k)); if (!what) return real(url, ...rest);
        window.__asked.add(what); return Promise.resolve(new Response(JSON.stringify(answers[what]), { headers: { "Tauri-Response": "ok", "content-type": "application/json" } })); }; }`,
    });
    await settings.send("Page.reload");
    await until("Settings asked for both", () => settings.run(`window.__asked?.size === 2 && !!document.querySelector(".settings-tabs")`));
    await settings.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: result.identifier });
  };
  await settings.send("Page.enable");
  await reopen(false, false);
  await sleep(300);
  must((await dots()) === "", `a dot without a reason: ${await dots()}`);
  await reopen(true, false);
  await until("the dot on About", async () => (await dots()) === "About, update available");
  await reopen(false, true);
  await until("the dot on Hooks", async () => (await dots()) === "Hooks, update available");
});
await check("11. a moved pet comes back to its spot after a restart", async () => {
  await pet.invoke("plugin:window|set_position", { value: { Physical: { x: 333, y: 222 } } });
  await until("position saved", () => JSON.parse(fs.readFileSync(path.join(data, "placements.json"), "utf8")).spots.api?.x === 333 || (cli(["hatch", "--project", "save", "mochi"]), false));
  await stop();
  await start();
  pet = await petWindow("api");
  const at = await pet.invoke("plugin:window|outer_position");
  must(at.x === 333 && at.y === 222, `came back at ${at.x}, ${at.y}`);
});
await check("24. after a restart pets stay out of sight until Claude works or they are asked for", async () => {
  // How visible the pet is: 0 to 1.
  const seen = (p) => p.run(`Math.max(0, ...[...document.querySelectorAll(".pet-window > *")].map((e) => +getComputedStyle(e).opacity))`);
  const restart = async () => {
    await stop();
    await start();
    pet = await petWindow("api");
    await until("the pet is drawn", () => pet.run(`!!document.querySelector(".pet-cat [role=button]")`));
  };
  await restart();
  for (let i = 0; i < 10; i++) {
    must((await seen(pet)) === 0, "a sleeping pet showed at the start");
    await sleep(150);
  }
  // `/hatch` for a project with a pet brings back that pet only.
  must(cli(["hatch", "--project", "save"]).status === 0, "hatch failed");
  const called = await petWindow("save");
  await until("the pet that was called shows", async () => (await seen(called)) === 1);
  must((await seen(pet)) === 0, "calling one pet brought back another");
  await restart();
  hook("UserPromptSubmit", "api");
  await until("Claude's work shows its pet", async () => (await seen(pet)) === 1);
  const other = await petWindow("save");
  must((await seen(other)) === 0, "another project's pet showed too");
  await other.invoke("plugin:event|emit", { event: "pets-wake", payload: null }); // what the tray's "Show all pets" sends
  await until("asked for, it shows", async () => (await seen(other)) === 1);
  await until("and it is awake", () => other.run(`document.querySelector(".pet-cat").dataset.live === "idle"`));
  // Never fading means never hidden, at the start too.
  const s = await pet.invoke("get_settings");
  const save = (hideAfterSecs) => pet.invoke("save_settings", { settings: { ...s, timings: { ...s.timings, hideAfterSecs } } });
  await save(0);
  await restart();
  await until("a pet that never fades shows at the start", async () => (await seen(pet)) === 1);
  await save(s.timings.hideAfterSecs);
});
await check("26. hidden, a pet falls asleep and stays away for the rest of the task, and wakes up with the next prompt or when Claude needs you, without a fade", async () => {
  const seen = () => pet.run(`Math.max(0, ...[...document.querySelectorAll(".pet-window > *")].map((e) => +getComputedStyle(e).opacity))`);
  const shows = (what, want) => until(what, async () => (await seen()) === want, 6000);
  // Every opacity and moment drawn from now on.
  const watch = () => pet.run(`(() => {
    const seen = (window.__seen = { opacities: [], moments: [] });
    const add = (list, v) => list.at(-1) === v || list.push(v);
    const look = () => {
      if (window.__seen !== seen) return;
      const cat = document.querySelector(".pet-cat");
      add(seen.opacities, +getComputedStyle(cat).opacity);
      add(seen.moments, cat.dataset.moment ?? "");
      requestAnimationFrame(look);
    };
    look();
  })()`);
  const only = async (moment, opacities) => {
    const seen = await pet.run(`window.__seen`);
    must(JSON.stringify(seen.opacities) === JSON.stringify(opacities), `it faded: ${seen.opacities}`);
    must(seen.moments.includes(moment), `no ${moment}: ${seen.moments}`);
    must(!seen.moments.some((m) => m === "bye" || m === "pop-in"), `it played ${seen.moments}`);
  };
  const back = async (what) => {
    await shows(what, 1);
    await sleep(300);
    await only("wake-up", [0, 1]);
  };
  const hide = async () => {
    await shows("it shows before it is hidden", 1);
    await watch();
    await pet.run(`document.querySelector(".pet-cat").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))`);
    await until("the menu opens", () => pet.run(`!!document.querySelector(".pet-menu")`));
    await pet.run(`[...document.querySelectorAll(".pet-menu *")].find((e) => e.textContent === "Hide this pet" && !e.children.length).click()`);
    await shows("it goes", 0);
    await only("fall-asleep", [1, 0]);
    await watch();
  };
  hook("PreToolUse", "api", { tool_name: "Bash" });
  await hide();
  for (const event of ["PostToolUse", "PostToolUseFailure", "PreToolUse", "Stop", "SessionStart"]) {
    hook(event, "api", { tool_name: "Bash" });
    await sleep(500);
    must((await seen()) === 0, `it came back on ${event}`);
  }
  must(cli(["say", "psst", "--project", "api"]).status === 0, "say failed");
  await sleep(500);
  must((await seen()) === 0, "it came back to say something");
  hook("UserPromptSubmit", "api");
  await back("a prompt brings it back");
  hook("PreToolUse", "api", { tool_name: "Bash" });
  await hide();
  hook("Notification", "api");
  await back("Claude needs you, so it is back");
  hook("PreToolUse", "api", { tool_name: "Bash" });
  await sleep(1800);
  must((await seen()) === 1, "it went away again by itself");
  await hide();
  must(cli(["hatch", "--project", "api"]).status === 0, "hatch failed");
  await back("/hatch brings it back");
  await hide();
  hook("Stop", "api");
});
await check("10e. releasing a pet closes its window and the app keeps running", async () => {
  const open = (await pages()).length;
  must(cli(["release", "api"]).status === 0, "release failed");
  await until("window closes", async () => (await pages()).length === open - 1);
  must(await healthy(), "the app stopped");
});

await check("21. the very first start hatches Mochi and shows the first steps", async () => {
  await stop();
  for (const f of ["placements.json", "settings.json"]) fs.rmSync(path.join(data, f), { force: true });
  await start();
  await petWindow("*");
  settings = await settingsWindow();
  await until("the first steps", async () => (await settings.text()).includes("Welcome!"));
});

await stop().catch(() => {});
await sleep(500);
fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
