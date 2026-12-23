#!/usr/bin/env node
// Installed as ~/.tweakcc/custom-patches.mjs. `claude-skin apply` (~/Code/claude-skin)
// now runs the patches in ~/.tweakcc/custom-patches/, and this file stays so
// that anything that still runs it goes through claude-skin. Like the old driver, a
// path argument writes a patched copy there instead of installing.
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const skin = path.join(os.homedir(), "Code/claude-skin/bin/claude-skin");
const [first, ...rest] = process.argv.slice(2);
const args = first !== undefined && !first.startsWith("-") ? ["--out", first, ...rest] : process.argv.slice(2);
const run = spawnSync(process.execPath, [skin, "apply", ...args], { stdio: "inherit" });
process.exitCode = run.status ?? 1;
