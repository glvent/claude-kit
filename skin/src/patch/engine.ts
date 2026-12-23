// Runs the patches over a binary's modules and groups them into features that
// apply all-or-nothing.
import os from "node:os";
import { Worker } from "node:worker_threads";
import type {
  Feature,
  FeatureResult,
  Finish,
  ModuleSet,
  PatchOutcome,
  RewriteResult,
  SyntaxGate,
  WorkerInput,
  WorkerOutput,
} from "../types.ts";
import { decode, loadNative } from "./native.ts";
import { applyPatches, loadPatches } from "./worker.ts";

export async function extractModules(binary: string, tweakccDist: string): Promise<ModuleSet> {
  const native = await loadNative(tweakccDist);
  const graph = await native.extractNativeInstallationModules(binary);
  if (!graph) throw new Error(`no module graph in ${binary}`);
  const loaded = graph.modules.filter((m) => m.loader === 1);
  return { names: loaded.map((m) => m.name), sources: loaded.map(decode) };
}

// Largest module first, each into the currently smallest group. Which modules
// share a worker can change what a patch's import resolver sees, so this
// balancing must stay as the old driver had it.
export function splitGroups(sources: string[], groups: number): number[][] {
  const gs = Array.from({ length: groups }, () => ({ mine: [] as number[], size: 0 }));
  const order = sources.map((_, i) => i).sort((a, b) => (sources[b] as string).length - (sources[a] as string).length);
  for (const i of order) {
    const g = gs.reduce((a, b) => (b.size < a.size ? b : a));
    g.mine.push(i);
    g.size += (sources[i] as string).length;
  }
  return gs.map((g) => g.mine);
}

export async function patchNames(patchModules: string[]): Promise<string[]> {
  const names = (await loadPatches(patchModules)).map((p) => p.name);
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) throw new Error(`two patches are named ${twice}`);
  return names;
}

function runWorker(input: WorkerInput): Promise<WorkerOutput> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { workerData: input });
    worker.once("message", ({ result, error }: { result?: WorkerOutput; error?: string }) =>
      error ? reject(new Error(error)) : resolve(result as WorkerOutput),
    );
    worker.once("error", reject);
  });
}

export async function runPass(
  set: ModuleSet,
  patchModules: string[],
  enabled: boolean[],
  opts: { workers?: number } = {},
): Promise<{ changed: Map<number, string>; outcomes: PatchOutcome[] }> {
  const count = opts.workers ?? Math.min(os.availableParallelism(), 8);
  const base = { names: set.names, sources: set.sources, patchModules, enabled };
  const outputs =
    count === 1
      ? [await applyPatches({ ...base, mine: set.sources.map((_, i) => i) })]
      : await Promise.all(
          splitGroups(set.sources, count)
            .filter((mine) => mine.length > 0)
            .map((mine) => runWorker({ ...base, mine })),
        );
  const changed = new Map<number, string>();
  const outcomes: PatchOutcome[] = enabled.map(() => ({ found: false, already: false, touched: [] }));
  for (const out of outputs) {
    for (const [i, src] of out.changed) changed.set(i, src);
    out.outcomes.forEach((o, p) => {
      const m = outcomes[p] as PatchOutcome;
      m.found ||= o.found;
      m.already ||= o.already;
      m.error ??= o.error;
      m.touched.push(...o.touched);
    });
  }
  for (const m of outcomes) m.touched.sort((a, b) => a - b);
  return { changed, outcomes };
}

// Keeps the features as given, drops patch names that do not exist, and runs
// every patch no feature lists as a feature of its own.
export function resolveFeatures(names: string[], features: Feature[]): { features: Feature[]; unknown: string[] } {
  const known = new Set(names);
  const unknown: string[] = [];
  const listed = new Set<string>();
  const kept: Feature[] = [];
  for (const f of features) {
    const patches = f.patches.filter((n) => {
      if (known.has(n)) return true;
      unknown.push(n);
      return false;
    });
    for (const n of patches) listed.add(n);
    if (patches.length > 0) kept.push({ ...f, patches });
  }
  for (const n of names) if (!listed.has(n)) kept.push({ name: n, patches: [n] });
  return { features: kept, unknown };
}

/** `name` and every feature that requires it, transitively. */
function dependents(features: Feature[], name: string): Set<string> {
  const out = new Set([name]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const f of features)
      if (!out.has(f.name) && f.requires?.some((r) => out.has(r))) {
        out.add(f.name);
        grew = true;
      }
  }
  return out;
}

export class StrictError extends Error {
  features: FeatureResult[];
  constructor(features: FeatureResult[]) {
    const skipped = features.filter((f) => f.status === "skipped");
    super(`strict: ${skipped.length} feature(s) skipped: ${skipped.map((f) => `${f.name} (${f.reason})`).join("; ")}`);
    this.name = "StrictError";
    this.features = features;
  }
}

export async function rewriteAll(
  set: ModuleSet,
  opts: {
    patchModules: string[];
    features: Feature[];
    strict?: boolean;
    gate?: SyntaxGate;
    finish?: Finish;
    workers?: number;
  },
): Promise<RewriteResult> {
  const names = await patchNames(opts.patchModules);
  const { features } = resolveFeatures(names, opts.features);
  const reasons = new Map<string, string>();
  const featureOf = new Map<string, string>();
  for (const f of features) for (const n of f.patches) featureOf.set(n, f.name);
  const patchIndex = (n: string): number => names.indexOf(n);
  // A fallback is in play only once the feature it stands in for has been skipped.
  const inPlay = (f: Feature): boolean => f.unless === undefined || reasons.has(f.unless);
  const results = (): FeatureResult[] =>
    features.filter(inPlay).map((f) => {
      const reason = reasons.get(f.name);
      return reason === undefined
        ? { name: f.name, status: "applied", patches: f.patches }
        : { name: f.name, status: "skipped", reason, patches: f.patches };
    });

  for (let passes = 1; ; passes++) {
    const live = features.filter((f) => !reasons.has(f.name) && inPlay(f));
    const enabled = names.map(() => false);
    for (const f of live) for (const n of f.patches) enabled[patchIndex(n)] = true;
    const { changed, outcomes } = await runPass(set, opts.patchModules, enabled, { workers: opts.workers });

    const failed = new Map<string, string>();
    for (const f of live)
      for (const n of f.patches) {
        const o = outcomes[patchIndex(n)] as PatchOutcome;
        if (o.error !== undefined) failed.set(f.name, `${n}: ${o.error.split("\n")[0]}`);
        else if (!o.found) failed.set(f.name, `${n}: target not found in any module`);
        else if (f.unique && o.touched.length > 1) failed.set(f.name, `${n}: target found in ${o.touched.length} modules, expected one`);
        if (failed.has(f.name)) break;
      }

    let byName = new Map<string, string>();
    for (const [i, src] of changed) byName.set(set.names[i] as string, src);
    if (failed.size === 0 && opts.finish) byName = opts.finish(byName, live);
    if (failed.size === 0 && opts.gate) {
      const gate = opts.gate;
      const bad = await gate(byName);
      for (const [module, message] of bad) {
        const at = set.names.indexOf(module);
        const touchers = live.filter((f) =>
          f.patches.some((n) => (outcomes[patchIndex(n)] as PatchOutcome).touched.includes(at)),
        );
        // The main UI module carries many features. Re-patch it alone without
        // each one in turn: the features whose absence makes it parse are to
        // blame. When no single absence does, every feature that touched it goes.
        const guilty: Feature[] = [];
        if (touchers.length > 1)
          for (const f of touchers) {
            const without = dependents(features, f.name);
            const some = names.map((n, p) => enabled[p] === true && !without.has(featureOf.get(n) as string));
            const out = await applyPatches({ ...set, mine: [at], patchModules: opts.patchModules, enabled: some });
            let src = out.changed[0]?.[1] ?? (set.sources[at] as string);
            // What `finish` adds depends on the features, so a feature can break the module through it.
            if (opts.finish) {
              const rest = live.filter((x) => !without.has(x.name));
              src = opts.finish(new Map([[module, src]]), rest).get(module) ?? src;
            }
            if ((await gate(new Map([[module, src]]))).size === 0) guilty.push(f);
          }
        for (const f of guilty.length > 0 ? guilty : touchers)
          if (!failed.has(f.name)) failed.set(f.name, `syntax error in ${module}: ${message}`);
      }
    }

    if (failed.size === 0) {
      const contaminated = names.filter((_, p) => enabled[p] && (outcomes[p] as PatchOutcome).already);
      return { changed: byName, features: results(), contaminated, passes };
    }
    for (const [name, reason] of failed) reasons.set(name, reason);
    if (opts.strict) throw new StrictError(results());
    // Disable what builds on a failed feature, transitively.
    for (let grew = true; grew; ) {
      grew = false;
      for (const f of features) {
        if (reasons.has(f.name)) continue;
        const dep = f.requires?.find((r) => reasons.has(r));
        if (dep !== undefined) {
          reasons.set(f.name, `requires ${dep}`);
          grew = true;
        }
      }
    }
  }
}
