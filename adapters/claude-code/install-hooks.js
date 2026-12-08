#!/usr/bin/env node
// Adds or removes the petbridge hooks in a Claude Code settings file.
// Usage: node install-hooks.js [--settings <file>] [--apply | --remove]
//   No flag: prints the planned change and writes nothing (dry run).
//   --apply: backs the file up next to it, then writes the change. Safe to run twice.
//   --remove: plans removal of only the petbridge entries (add --apply to write it).
// Other hooks in the file are kept as they are. Invalid JSON stops the run without writing.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { HOOK_TO_PBP } = require("./petbridge.js");

const MARKER = "petbridge.js";
const SCRIPT = path.resolve(__dirname, "petbridge.js");

/** The hook command. Quoted so a path with spaces still works. */
function hookCommand(scriptPath = SCRIPT) {
  return `node "${scriptPath}" emit --source claude-code`;
}

function isOurs(group) {
  return (
    group != null &&
    Array.isArray(group.hooks) &&
    group.hooks.some((h) => h && typeof h.command === "string" && h.command.includes(MARKER))
  );
}

/**
 * Returns a new settings object with our hooks added (or removed). The input is not changed.
 * `events` lists the hook events that changed.
 */
function planHooks(settings, { remove = false, scriptPath = SCRIPT } = {}) {
  const next = JSON.parse(JSON.stringify(settings || {}));
  const hooks = next.hooks && typeof next.hooks === "object" ? next.hooks : {};
  const events = [];

  for (const event of Object.keys(HOOK_TO_PBP)) {
    const before = Array.isArray(hooks[event]) ? hooks[event] : [];
    const kept = before.filter((g) => !isOurs(g));
    const after = remove
      ? kept
      : [...kept, { hooks: [{ type: "command", command: hookCommand(scriptPath), timeout: 5 }] }];
    if (JSON.stringify(before) !== JSON.stringify(after)) events.push(event);
    if (after.length > 0) hooks[event] = after;
    else delete hooks[event];
  }

  if (Object.keys(hooks).length > 0) next.hooks = hooks;
  else delete next.hooks;
  return { settings: next, events };
}

function readSettings(file) {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, "utf8");
  if (text.trim() === "") return {};
  return JSON.parse(text); // throws on invalid JSON, so nothing is written
}

function parseArgs(argv) {
  const args = { file: path.join(os.homedir(), ".claude", "settings.json"), apply: false, remove: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--settings") args.file = path.resolve(argv[++i] || "");
    else if (argv[i] === "--apply") args.apply = true;
    else if (argv[i] === "--remove") args.remove = true;
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  return args;
}

/** Runs the CLI. Returns a message for the user. Throws on bad input. */
function run(argv) {
  const args = parseArgs(argv);
  const current = readSettings(args.file);
  const { settings, events } = planHooks(current, { remove: args.remove });
  const verb = args.remove ? "remove" : "add";

  if (events.length === 0) return `No change needed in ${args.file}`;
  const lines = events.map((e) => `  ${verb === "add" ? "+" : "-"} ${e}`);
  const header = `${args.apply ? "Applying" : "Dry run:"} ${verb} petbridge hooks in ${args.file}`;
  if (!args.apply) return [header, ...lines, "Nothing written. Run again with --apply to write."].join("\n");

  if (fs.existsSync(args.file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backup = `${args.file}.bak-${stamp}`;
    fs.copyFileSync(args.file, backup);
    lines.push(`  backup: ${backup}`);
  } else {
    fs.mkdirSync(path.dirname(args.file), { recursive: true });
  }
  fs.writeFileSync(args.file, JSON.stringify(settings, null, 2) + "\n");
  return [header, ...lines].join("\n");
}

module.exports = { planHooks, hookCommand, isOurs, readSettings, run, MARKER };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (err) {
    console.error(`install-hooks: ${err.message}`);
    process.exit(1);
  }
}
