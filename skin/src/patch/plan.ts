// What an apply and `check` run: every patch, then the runtime for the slots.
import type { Feature, Finish } from "../types.ts";
import { hasRuntime, renderRuntime } from "../runtime/render.ts";
import { features } from "./index.ts";
import { beforeExport } from "./inject.ts";

export type PatchPlan = { patchModules: string[]; features: Feature[]; finish: Finish };

/**
 * Adds the runtime to every module that calls it. It is built from the
 * features that applied, so the binary never names a slot or a host binding
 * it does not have.
 */
export const injectRuntime: Finish = (changed, applied) => {
  const slots = applied.flatMap((f) => f.slots ?? []);
  if (slots.length === 0) return changed;
  const runtime = renderRuntime({ slots, host: applied.flatMap((f) => f.host ?? []) });
  const out = new Map(changed);
  for (const [name, src] of changed)
    if (src.includes("__claudeSkin.") && !hasRuntime(src)) out.set(name, beforeExport(src, runtime));
  return out;
};

export const patchPlan: PatchPlan = {
  patchModules: [new URL("./index.ts", import.meta.url).href],
  features,
  finish: injectRuntime,
};
