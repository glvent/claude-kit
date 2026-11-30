import fs from "node:fs";
import type { Paths } from "../paths.ts";
import type { FileStamp, State } from "../types.ts";
import { matchesStamp, stampOf } from "./state.ts";

export type SourceChoice = { source: string; fresh: boolean };

export async function chooseSource(paths: Paths, state: State): Promise<SourceChoice> {
  const ours =
    state.binary === paths.binary &&
    (await matchesStamp(paths.binary, state.installed)) &&
    (await matchesStamp(paths.baseBin, state.base, { quick: true }));
  return ours ? { source: paths.baseBin, fresh: false } : { source: paths.binary, fresh: true };
}

export async function adoptBase(paths: Paths): Promise<FileStamp> {
  fs.mkdirSync(paths.home, { recursive: true });
  const tmp = `${paths.baseBin}.${process.pid}.tmp`;
  try {
    // An APFS clone costs no disk; elsewhere this falls back to a real copy.
    fs.copyFileSync(paths.binary, tmp, fs.constants.COPYFILE_FICLONE);
    fs.renameSync(tmp, paths.baseBin);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  return stampOf(paths.baseBin);
}

/**
 * False when tweakcc is in use and the installed binary is not the one it last
 * wrote: a new Claude Code version, or tweakcc mid-apply with its unpatched
 * backup in place. A base adopted then would lack every tweakcc patch.
 */
export async function fromTweakcc(paths: Paths): Promise<boolean> {
  let binaries: Record<string, FileStamp> | undefined;
  try {
    binaries = JSON.parse(fs.readFileSync(paths.appliedJson, "utf8")).binaries;
  } catch {
    return true;
  }
  if (!binaries || Object.keys(binaries).length === 0) return true;
  return matchesStamp(paths.binary, binaries[paths.binary] ?? null);
}
