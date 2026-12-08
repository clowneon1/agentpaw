// Run: node --test adapters/claude-code/install-hooks.test.js
// Only uses temp files. Never touches ~/.claude/settings.json.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { planHooks, isOurs, run, MARKER } = require("./install-hooks.js");
const { HOOK_TO_PBP } = require("./petbridge.js");

const SCRIPT = path.join(__dirname, "install-hooks.js");
const OTHER_HOOK = { hooks: [{ type: "command", command: "echo mine" }] };

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "petbridge-hooks-"));
}

test("adds one petbridge hook per mapped event and keeps the user's own hooks", () => {
  const original = { model: "x", hooks: { Stop: [OTHER_HOOK] } };
  const { settings, events } = planHooks(original);
  assert.deepEqual(new Set(events), new Set(Object.keys(HOOK_TO_PBP)));
  assert.equal(settings.model, "x");
  assert.deepEqual(settings.hooks.Stop[0], OTHER_HOOK, "user's hook is kept first");
  assert.equal(settings.hooks.Stop.length, 2);
  assert.ok(isOurs(settings.hooks.Stop[1]));
  assert.ok(settings.hooks.Stop[1].hooks[0].command.includes("--source claude-code"));
  // The input is not changed.
  assert.deepEqual(original, { model: "x", hooks: { Stop: [OTHER_HOOK] } });
});

test("planning twice gives the same result, so the install is idempotent", () => {
  const once = planHooks({}).settings;
  const twice = planHooks(once);
  assert.deepEqual(twice.settings, once);
  assert.deepEqual(twice.events, [], "second plan changes nothing");
});

test("remove takes out only petbridge entries and drops empty keys", () => {
  const withOwn = planHooks({ hooks: { Stop: [OTHER_HOOK] } }).settings;
  const removed = planHooks(withOwn, { remove: true }).settings;
  assert.deepEqual(removed, { hooks: { Stop: [OTHER_HOOK] } });
  const clean = planHooks(planHooks({}).settings, { remove: true });
  assert.deepEqual(clean.settings, {}, "no hooks key left behind");
});

test("paths with spaces are quoted in the command", () => {
  const { settings } = planHooks({}, { scriptPath: "C:\\My Apps\\petbridge.js" });
  assert.equal(
    settings.hooks.Stop[0].hooks[0].command,
    'node "C:\\My Apps\\petbridge.js" emit --source claude-code',
  );
});

test("dry run writes nothing; --apply backs up, writes, and a second run is a no-op", () => {
  const dir = tempDir();
  const file = path.join(dir, "settings.json");
  const original = JSON.stringify({ hooks: { Stop: [OTHER_HOOK] } }, null, 2);
  fs.writeFileSync(file, original);

  const dry = run(["--settings", file]);
  assert.match(dry, /Dry run/);
  assert.equal(fs.readFileSync(file, "utf8"), original, "dry run leaves the file alone");
  assert.equal(fs.readdirSync(dir).length, 1, "dry run makes no backup");

  const applied = run(["--settings", file, "--apply"]);
  assert.match(applied, /backup:/);
  const backups = fs.readdirSync(dir).filter((f) => f.includes(".bak-"));
  assert.equal(backups.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, backups[0]), "utf8"), original, "backup matches the original");
  const written = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.ok(written.hooks.Stop.some(isOurs));
  assert.match(fs.readFileSync(file, "utf8"), new RegExp(MARKER.replace(".", "\\.")));

  assert.equal(run(["--settings", file, "--apply"]), `No change needed in ${file}`);
});

test("--remove --apply undoes the install and keeps the user's hook", () => {
  const dir = tempDir();
  const file = path.join(dir, "settings.json");
  fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [OTHER_HOOK] } }));
  run(["--settings", file, "--apply"]);
  const dry = run(["--settings", file, "--remove"]);
  assert.match(dry, /Dry run: remove/);
  run(["--settings", file, "--remove", "--apply"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), { hooks: { Stop: [OTHER_HOOK] } });
});

test("invalid JSON stops the run and leaves the file untouched", () => {
  const dir = tempDir();
  const file = path.join(dir, "settings.json");
  fs.writeFileSync(file, "{ not json");
  const result = spawnSync(process.execPath, [SCRIPT, "--settings", file, "--apply"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /install-hooks:/);
  assert.equal(fs.readFileSync(file, "utf8"), "{ not json");
  assert.equal(fs.readdirSync(dir).length, 1, "no backup or other file was written");
});

test("an unknown argument is refused", () => {
  const result = spawnSync(process.execPath, [SCRIPT, "--nope"], { encoding: "utf8" });
  assert.equal(result.status, 1);
});
