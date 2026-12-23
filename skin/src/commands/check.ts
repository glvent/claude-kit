import fs from "node:fs";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";
import { chooseSource } from "../install/base.ts";
import { summarize } from "../install/report.ts";
import { bundleFit } from "../install/inspect.ts";
import { readState } from "../install/state.ts";
import { extractModules, rewriteAll } from "../patch/engine.ts";
import { checkSyntax } from "../patch/gate.ts";
import { patchPlan } from "../patch/plan.ts";

/**
 * A dry run: nothing is written, not even the report. Point `--binary` at a
 * new Claude Code before updating to see which features would still apply,
 * and which bundle features the runtime would then leave out.
 */
export async function check(
  paths: Paths,
  opts: { binary: string | null; log: (line: string) => void },
): Promise<number> {
  const started = Date.now();
  const { log } = opts;
  try {
    const source = opts.binary ?? (await chooseSource(paths, readState(paths))).source;
    const set = await extractModules(source, paths.tweakccDist);
    const plan = patchPlan(paths);
    const result = await rewriteAll(set, { ...plan, strict: false, gate: checkSyntax });
    for (const f of result.features)
      log(f.status === "applied" ? `ok ${f.name}` : `skipped ${f.name}: ${f.reason ?? "skipped"}`);
    // The slots and host bindings an apply would build the runtime with, against the bundle as last built.
    const applied = new Set(result.features.filter((f) => f.status === "applied").map((f) => f.name));
    const kept = plan.features.filter((f) => applied.has(f.name));
    let leftOut: string[] = [];
    if (fs.existsSync(paths.bundle)) {
      leftOut = bundleFit(paths.bundle, { slots: kept.flatMap((f) => f.slots ?? []), host: kept.flatMap((f) => f.host ?? []) }).leftOut;
      for (const line of leftOut) log(`bundle: ${line}`);
    } else log(`no bundle at ${paths.bundle}, so its features were not checked; run \`claude-skin build\``);
    if (result.contaminated.length > 0)
      log(`already patched: ${result.contaminated.join(", ")}; the input is not a pristine base`);
    const report: Report = {
      at: new Date(started).toISOString(),
      command: "check",
      binary: paths.binary,
      base: source,
      adoptedBase: false,
      strict: false,
      out: null,
      installed: false,
      changedModules: [...result.changed.keys()].sort(),
      features: result.features,
      passes: result.passes,
      warnings: [],
      durationMs: Date.now() - started,
    };
    // The per-feature lines above already carry the skips.
    log((summarize(report).at(-1) ?? ""));
    const clean = result.features.every((f) => f.status === "applied") && result.contaminated.length === 0 && leftOut.length === 0;
    return clean ? 0 : 1;
  } catch (e) {
    log(`claude-skin: failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}
