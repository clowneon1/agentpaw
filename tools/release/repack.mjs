// Packs the current target/release/agentpaw.exe into the installer again, after it was signed.
// Uses the installer script and the NSIS copy that `tauri build --bundles nsis` left behind.
//
//   node tools/release/repack.mjs      after a full installer build, on the same machine

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { newestNsis } from "./nsis.mjs";

const release = fileURLToPath(new URL("../../app/src-tauri/target/release/", import.meta.url));
const scripts = path.join(release, "nsis", "x64");
const cache = path.join(process.env.LOCALAPPDATA, "tauri");
const makensis = path.join(cache, newestNsis(fs.readdirSync(cache)), "makensis.exe");

const bundle = path.join(release, "bundle", "nsis");
const { version } = JSON.parse(fs.readFileSync(new URL("../../app/src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const installer = path.join(bundle, `agentpaw_${version}_x64-setup.exe`);
if (!fs.existsSync(installer)) throw new Error(`build the installer first: ${installer}`);

const output = path.join(scripts, "nsis-output.exe");
fs.rmSync(output, { force: true });
execFileSync(makensis, ["-INPUTCHARSET", "UTF8", "-OUTPUTCHARSET", "UTF8", "-V2", "installer.nsi"], { cwd: scripts, stdio: "inherit" });
fs.copyFileSync(output, installer);
fs.rmSync(output);
console.log(`packed ${installer}`);
