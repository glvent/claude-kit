// Full native applies share tweakcc's in-memory modules and its one signed output.
import fs from "node:fs";
import path from "node:path";
import { build, builtFingerprint, bundleFingerprint } from "./commands/build.ts";
import { bundleFit, readRuntime } from "./install/inspect.ts";
import { acquireLock } from "./install/lock.ts";
import { writePatchError, writeReport } from "./install/report.ts";
import { patchFingerprint } from "./install/state.ts";
import { requireFreeSpace, smoke, swapIn } from "./install/swap.ts";
import { resolvePaths } from "./paths.ts";
import { rewriteAll, StrictError } from "./patch/engine.ts";
import { checkSyntax } from "./patch/gate.ts";
import { patchPlan } from "./patch/plan.ts";
import { ABI } from "./runtime/abi.ts";
import type { Report } from "./types.ts";

export { main } from "./cli.ts";

export function begin(binary: string, base: string, version: string, dir: string) {
  const paths = resolvePaths({ ...process.env, CLAUDE_SKIN_BINARY: binary, CLAUDE_SKIN_TWEAKCC_DIR: dir });
  const started = Date.now();
  const before = fs.statSync(paths.binary);
  const fingerprint = patchFingerprint(paths);
  const report: Report = {
    at: new Date(started).toISOString(), command: "apply", binary: paths.binary, base,
    adoptedBase: false, strict: process.env.TWEAKCC_SKIN_STRICT !== "0", out: null, installed: false,
    changedModules: [], features: [], passes: 0, warnings: [], durationMs: 0,
  };
  const release = acquireLock(paths);
  const staged = { ...paths, bundle: path.join(paths.home, "candidate.cjs") };
  let bundle = paths.bundle;
  return {
    fingerprint,
    async rewrite(sources: Map<string, string>): Promise<string> {
      if (builtFingerprint(paths) !== bundleFingerprint(paths)) {
        const lines: string[] = [];
        if (await build(staged, { log: line => lines.push(line) })) throw new Error(lines.join("\n"));
        bundle = staged.bundle;
      }
      const result = await rewriteAll({ names: [...sources.keys()], sources: [...sources.values()] },
        { ...patchPlan(paths), strict: report.strict, gate: checkSyntax });
      report.features = result.features;
      report.passes = result.passes;
      report.changedModules = [...result.changed.keys()].sort();
      if (result.contaminated.length || !result.changed.size)
        throw new Error("Expected a pristine backup. Already patched or incompatible modules: " + result.contaminated.join(", "));
      for (const [name, text] of result.changed) sources.set(name, text);
      const count = result.features.filter(f => f.status === "applied").length;
      return count + "/" + result.features.length + " skin patches";
    },
    async install(repack: (file: string) => Promise<void>) {
      const size = fs.statSync(base).size;
      requireFreeSpace(paths.home, size * 1.1);
      fs.rmSync(paths.nextBin, { force: true });
      await repack(paths.nextBin);
      fs.chmodSync(paths.nextBin, 0o755);
      await smoke(paths.nextBin, { minSize: size * 0.9, expectVersion: version });
      const embedded = readRuntime(paths.nextBin);
      if (!embedded || embedded.abi !== ABI) throw new Error("Missing or incompatible skin runtime");
      const fit = bundleFit(bundle, embedded);
      if (fit.abi !== embedded.abi) throw new Error("Incompatible skin bundle");
      report.warnings.push(...fit.leftOut);
      if (report.strict && fit.leftOut.length) throw new Error(fit.leftOut.join("\n"));
      const current = fs.statSync(paths.binary);
      if (current.ino !== before.ino || current.size !== before.size || current.mtimeMs !== before.mtimeMs)
        throw new Error("Claude Code changed during apply. Run tweakcc --apply again.");
      if (fingerprint !== patchFingerprint(paths) || builtFingerprint({ ...paths, bundle }) !== bundleFingerprint(paths))
        throw new Error("Patch or bundle inputs changed during apply. Run tweakcc --apply again.");
      const previous = bundle === staged.bundle && fs.existsSync(paths.bundle) ? fs.readFileSync(paths.bundle) : null;
      if (bundle === staged.bundle) fs.renameSync(bundle, paths.bundle);
      try {
        swapIn(paths, paths.nextBin);
      } catch (error) {
        if (previous) {
          fs.writeFileSync(staged.bundle, previous);
          fs.renameSync(staged.bundle, paths.bundle);
        } else if (bundle === staged.bundle) fs.rmSync(paths.bundle, { force: true });
        throw error;
      }
      report.installed = true;
      fs.rmSync(paths.stateJson, { force: true });
    },
    close(error?: unknown) {
      try {
        if (error instanceof StrictError) report.features = error.features;
        if (error) report.error = error instanceof Error ? error.message : String(error);
        report.durationMs = Date.now() - started;
        writeReport(paths.reportJson, report);
        writePatchError(paths, report);
      } finally {
        fs.rmSync(paths.nextBin, { force: true });
        fs.rmSync(staged.bundle, { force: true });
        release();
      }
    },
  };
}
