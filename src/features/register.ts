import type { RuntimeApi, SlotKind } from "../runtime/api.ts";
import { SLOT_KINDS, type BundleFeature } from "./feature.ts";

/** A feature goes in whole or not at all, so a look is never half-applied. */
export function registerFeatures(api: RuntimeApi, features: BundleFeature[]): void {
  const taken = new Set<string>();
  for (const feature of features) {
    const entries: [SlotKind, string, unknown][] = [];
    for (const kind of SLOT_KINDS)
      for (const [slot, fn] of Object.entries(feature[kind] ?? {})) entries.push([kind, slot, fn]);

    const missingSlots = [...new Set(entries.map((e) => e[1]))].filter((s) => !api.slots.includes(s));
    const missingHost = feature.host.filter((h) => !api.host.includes(h));
    const claimed = entries.filter(([kind, slot]) => taken.has(`${kind}:${slot}`)).map(([kind, slot]) => `${kind} ${slot}`);
    if (missingSlots.length || missingHost.length || claimed.length) {
      const why = [
        missingSlots.length && `missing slots: ${missingSlots.join(", ")}`,
        missingHost.length && `missing host bindings: ${missingHost.join(", ")}`,
        claimed.length && `already claimed by an earlier feature: ${claimed.join(", ")}`,
      ].filter(Boolean);
      api.log(`feature ${feature.name} left out; ${why.join("; ")}`);
      continue;
    }
    for (const [kind, slot, fn] of entries) {
      taken.add(`${kind}:${slot}`);
      api.add(feature.name, kind, slot, fn);
    }
  }
}
