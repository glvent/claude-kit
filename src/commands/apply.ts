import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";
import { adoptBase, chooseSource, fromTweakcc } from "../install/base.ts";
import { acquireLock, LockedError } from "../install/lock.ts";
import { summarize, writePatchError, writeReport } from "../install/report.ts";
import { patchFingerprint, readState, stampOf, writeState } from "../install/state.ts";
import { recordApplied, repack, requireFreeSpace, smoke, swapIn, versionOf } from "../install/swap.ts";
import { extractModules, rewriteAll, StrictError } from "../patch/engine.ts";
import { checkSyntax } from "../patch/gate.ts";
import { patchPlan } from "../patch/plan.ts";

export type ApplyOptions = { strict: boolean; out: string | null; log: (line: string) => void };

/** The closest ancestor of `dir` that exists, since `home` may not be created yet. */
export function nearestExisting(dir: string): string {
  let cur = path.resolve(dir);
  while (!fs.existsSync(cur)) {
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  return cur;
}

export async function apply(paths: Paths, opts: ApplyOptions): Promise<number> {
  const started = Date.now();
  const { out, strict, log } = opts;
  const report: Report = {
    at: new Date(started).toISOString(),
    command: "apply",
    binary: paths.binary,
    base: paths.binary,
    adoptedBase: false,
    strict,
    out,
    installed: false,
    changedModules: [],
    features: [],
    passes: 0,
    warnings: [],
    durationMs: 0,
  };
  let release: (() => void) | null = null;
  try {
    // --out never touches paths.home, so it needs no lock either.
    if (out === null) release = acquireLock(paths);
    const state = readState(paths);
    const choice = await chooseSource(paths, state);
    if (out === null && choice.fresh && !(await fromTweakcc(paths)))
      throw new Error(
        `${paths.binary} is not the binary tweakcc patched (tweakcc may still be applying). Run \`tweakcc --apply -y\`, then \`claude-skin apply\`.`,
      );
    const before = fs.statSync(paths.binary);
    report.base = choice.source;
    report.adoptedBase = out === null && choice.fresh;
    const set = await extractModules(choice.source, paths.tweakccDist);
    const result = await rewriteAll(set, {
      ...patchPlan(paths),
      strict,
      gate: checkSyntax,
    });
    report.features = result.features;
    report.passes = result.passes;
    report.changedModules = [...result.changed.keys()].sort();

    if (choice.fresh && result.contaminated.length > 0) {
      const names = result.contaminated.slice(0, 3).join(", ");
      throw new Error(
        `${choice.source} already carries custom patches (${names}…), so it cannot be the base. Run \`tweakcc --apply -y\`, then \`claude-skin apply\`.`,
      );
    }
    if (result.changed.size === 0) throw new Error("no feature applied");

    const expect = await versionOf(choice.source);
    const size = fs.statSync(choice.source).size;

    if (out !== null) {
      requireFreeSpace(path.dirname(path.resolve(out)), size * 1.1);
      await repack(paths, choice.source, result.changed, out);
      await smoke(out, { minSize: size * 0.9, expectVersion: expect });
      report.durationMs = Date.now() - started;
      writeReport(out + ".report.json", report);
    } else {
      requireFreeSpace(nearestExisting(paths.home), size * 1.1);
      const baseStamp = choice.fresh ? await adoptBase(paths) : state.base;
      await repack(paths, paths.baseBin, result.changed, paths.nextBin);
      await smoke(paths.nextBin, { minSize: size * 0.9, expectVersion: expect });
      // Something else, tweakcc most likely, replaced the binary while this ran. Its copy wins.
      const now = fs.statSync(paths.binary);
      if (now.size !== before.size || now.mtimeMs !== before.mtimeMs)
        throw new Error(`${paths.binary} changed during the apply, so nothing was installed. Run \`claude-skin apply\` again.`);
      swapIn(paths, paths.nextBin);
      report.installed = true;
      const stamp = await stampOf(paths.binary);
      const warning = recordApplied(paths, stamp);
      if (warning) report.warnings.push(warning);
      writeState(paths, {
        version: 1,
        binary: paths.binary,
        installed: stamp,
        base: baseStamp,
        patchFingerprint: patchFingerprint(paths),
        held: false,
      });
      report.durationMs = Date.now() - started;
      writeReport(paths.reportJson, report);
      writePatchError(paths, report);
    }
    report.durationMs = Date.now() - started;
    for (const line of summarize(report)) log(line);
    // 3: done, but with features skipped. Callers that only read the exit code must not take that for a full apply.
    return report.features.some((f) => f.status === "skipped") ? 3 : 0;
  } catch (e) {
    const locked = e instanceof LockedError;
    report.error = e instanceof Error ? e.message : String(e);
    if (e instanceof StrictError) report.features = e.features;
    report.durationMs = Date.now() - started;
    if (!locked) {
      if (out === null) fs.rmSync(paths.nextBin, { force: true });
      else fs.rmSync(out, { force: true });
      // The report must never mask the original failure.
      if (out === null) {
        try {
          writeReport(paths.reportJson, report);
          writePatchError(paths, report);
        } catch {}
      }
    }
    for (const line of summarize(report)) log(line);
    return 1;
  } finally {
    release?.();
  }
}
