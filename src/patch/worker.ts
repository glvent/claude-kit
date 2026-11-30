// Applies every enabled patch to some of the modules, in a worker thread or
// inline. The engine splits the modules across workers, since each patch's
// regexes scan all ~70 MB of source and the modules are independent.
import { parentPort, workerData } from "node:worker_threads";
import type { Patch, WorkerInput, WorkerOutput } from "../types.ts";
import { importResolver, moduleBase } from "./imports.ts";

/** The patches of every module, in order. The engine and its workers must agree on this list. */
export async function loadPatches(patchModules: string[]): Promise<Patch[]> {
  const all: Patch[] = [];
  for (const url of patchModules) all.push(...((await import(url)) as { patches: Patch[] }).patches);
  return all;
}

export async function applyPatches(input: WorkerInput): Promise<WorkerOutput> {
  const { names, sources, mine, enabled } = input;
  const patches = await loadPatches(input.patchModules);
  const byBase = new Map(names.map((name, i) => [moduleBase(name), i]));
  const changed = new Map<number, string>();
  const current = (i: number): string => changed.get(i) ?? (sources[i] as string);
  // Patches that call Claude Code's own helpers find them with ctx.imported.
  const ctx = {
    imported: importResolver((chunk) => (byBase.has(chunk) ? current(byBase.get(chunk) as number) : undefined)),
  };
  const outcomes = patches.map(() => ({ found: false, already: false, touched: [] as number[] }) as WorkerOutput["outcomes"][number]);
  patches.forEach((patch, p) => {
    if (!enabled[p]) return;
    const outcome = outcomes[p] as WorkerOutput["outcomes"][number];
    for (const i of mine) {
      const src = current(i);
      let next: string | null;
      try {
        next = patch(src, ctx);
      } catch (err) {
        outcome.error ??= err instanceof Error ? (err.stack ?? err.message) : String(err);
        continue;
      }
      if (next === null) continue;
      outcome.found = true;
      if (next === src) outcome.already = true;
      else {
        changed.set(i, next);
        outcome.touched.push(i);
      }
    }
  });
  return { changed: [...changed], outcomes };
}

// workerData is only set when the engine spawned this file as a thread, so
// importing it in tests or inline does nothing.
if (parentPort && workerData?.patchModules) {
  try {
    parentPort.postMessage({ result: await applyPatches(workerData) });
  } catch (err) {
    parentPort.postMessage({ error: err instanceof Error ? (err.stack ?? err.message) : String(err) });
  }
}
