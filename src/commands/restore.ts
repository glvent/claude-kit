import fs from "node:fs";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";
import { acquireLock } from "../install/lock.ts";
import { writePatchError } from "../install/report.ts";
import { readState, stampOf, writeState } from "../install/state.ts";
import { recordApplied, requireFreeSpace, smoke, swapIn, versionOf } from "../install/swap.ts";
import { nearestExisting } from "./apply.ts";

/** Reinstalls the base and sets `held`, so `up` does not patch it again. */
export async function restore(paths: Paths, opts: { log: (line: string) => void }): Promise<number> {
  const { log } = opts;
  let release: (() => void) | null = null;
  try {
    release = acquireLock(paths);
    const state = readState(paths);
    if (state.base === null || !fs.existsSync(paths.baseBin))
      throw new Error("no base to restore: run `claude-skin apply` first");
    requireFreeSpace(nearestExisting(paths.home), state.base.size * 1.1);
    fs.rmSync(paths.nextBin, { force: true });
    fs.copyFileSync(paths.baseBin, paths.nextBin, fs.constants.COPYFILE_FICLONE);
    fs.chmodSync(paths.nextBin, 0o755);
    await smoke(paths.nextBin, { minSize: state.base.size, expectVersion: await versionOf(paths.baseBin) });
    swapIn(paths, paths.nextBin);
    const stamp = await stampOf(paths.binary);
    const warning = recordApplied(paths, stamp);
    writeState(paths, { ...state, installed: stamp, held: true });
    const cleared: Report = {
      at: new Date().toISOString(),
      command: "restore",
      binary: paths.binary,
      base: paths.baseBin,
      adoptedBase: false,
      strict: false,
      out: null,
      installed: true,
      changedModules: [],
      features: [],
      passes: 0,
      warnings: [],
      durationMs: 0,
    };
    writePatchError(paths, cleared);
    if (warning) log(warning);
    log(`claude-skin: restored the base to ${paths.binary}; run \`claude-skin apply\` to patch again`);
    return 0;
  } catch (e) {
    // Without the lock, next.bin belongs to another run.
    if (release) fs.rmSync(paths.nextBin, { force: true });
    log(`claude-skin: failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  } finally {
    release?.();
  }
}
