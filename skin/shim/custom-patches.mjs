#!/usr/bin/env node
// Compatibility entry for tools that still call ~/.tweakcc/custom-patches.mjs.
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const skin = path.join(os.homedir(), "Code/claude-kit/dist/index.mjs");
const [first, ...rest] = process.argv.slice(2);
const args = first !== undefined && !first.startsWith("-") ? ["--out", first, ...rest] : process.argv.slice(2);
const run = spawnSync(process.execPath, [skin, "skin", "apply", ...args], { stdio: "inherit" });
process.exitCode = run.status ?? 1;
