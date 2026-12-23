import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// pnpm drops the exec bit of node-pty's spawn helper, and spawn then fails with posix_spawnp.
export function loadPty() {
  const require = createRequire(import.meta.url);
  const pkg = path.dirname(require.resolve("node-pty/package.json"));
  const helper = path.join(pkg, "prebuilds", `${process.platform}-${process.arch}`, "spawn-helper");
  try {
    if ((fs.statSync(helper).mode & 0o111) !== 0o111) fs.chmodSync(helper, 0o755);
  } catch {
    // No prebuilt helper for this platform: node-pty built from source and needs no fix.
  }
  return require("node-pty") as typeof import("node-pty");
}
