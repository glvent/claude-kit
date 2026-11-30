#!/usr/bin/env node
// Installed as ~/.tweakcc/custom-patches.mjs. `veneer apply` (~/Code/veneer)
// now runs the patches in ~/.tweakcc/custom-patches/, and this file stays so
// that anything that still runs it goes through veneer. Like the old driver, a
// path argument writes a patched copy there instead of installing.
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const veneer = path.join(os.homedir(), "Code/veneer/bin/veneer");
const [first, ...rest] = process.argv.slice(2);
const args = first !== undefined && !first.startsWith("-") ? ["--out", first, ...rest] : process.argv.slice(2);
const run = spawnSync(process.execPath, [veneer, "apply", ...args], { stdio: "inherit" });
process.exitCode = run.status ?? 1;
