// What `apply` and `check` run: claude-skin's own patches, then the legacy patches
// that no native feature has replaced yet, then the runtime for the slots.
import { pathToFileURL } from "node:url";
import type { Paths } from "../paths.ts";
import type { Feature, Finish } from "../types.ts";
import { hasRuntime, renderRuntime } from "../runtime/render.ts";
import { features as native } from "./index.ts";
import { beforeExport } from "./inject.ts";
import { features as legacy } from "./legacy/features.ts";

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

export function patchPlan(paths: Paths): PatchPlan {
  // A native feature takes over the legacy feature of the same name. That one
  // stays as its fallback, so a native anchor that breaks does not cost the look.
  const names = new Set(native.map((f) => f.name));
  const fallback = (f: Feature): Feature => (names.has(f.name) ? { ...f, name: `${f.name} (legacy)`, unless: f.name } : f);
  return {
    // Native first: its anchors are the stock shapes, before any legacy rewrite.
    patchModules: [new URL("./index.ts", import.meta.url).href, pathToFileURL(paths.legacyIndex).href],
    features: [...native, ...legacy.map(fallback)],
    finish: injectRuntime,
  };
}
