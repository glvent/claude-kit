import type { RuntimeApi, SlotKind } from "../runtime/api.ts";
import { SLOT_KINDS, type BundleFeature, type Callback } from "./feature.ts";

/** A value callback and the feature it came from. */
type Link = { feature: string; fn: Callback };

/**
 * One value callback from a chain: each later feature's callback gets the
 * earlier one's result as its stock. The runtime knows the slot by its first
 * feature only, so a later callback that throws is caught here: it is off until
 * restart, with one log line, and its stock passes through.
 */
function chain(api: RuntimeApi, slot: string, links: Link[]): Callback {
  const [first, ...rest] = links as [Link, ...Link[]];
  const off = new Set<string>();
  return (stock, ctx) => {
    let out = first.fn(stock, ctx);
    for (const link of rest) {
      if (off.has(link.feature)) continue;
      try {
        out = link.fn(out, ctx);
      } catch (err) {
        off.add(link.feature);
        api.log(`feature ${link.feature} is off until restart: slot ${slot}: ${(err as Error)?.stack ?? String(err)}`);
      }
    }
    return out;
  };
}

/**
 * A feature goes in whole or not at all, so a look is never half-applied.
 * A `fill`, `props` or `gate` slot belongs to the first feature that fills it.
 * A `value` slot chains: later features transform what earlier ones gave.
 */
export function registerFeatures(api: RuntimeApi, features: BundleFeature[]): void {
  const taken = new Set<string>();
  const values = new Map<string, Link[]>();
  const order: [string, SlotKind, string, unknown][] = [];
  for (const feature of features) {
    const entries: [SlotKind, string, unknown][] = [];
    for (const kind of SLOT_KINDS)
      for (const [slot, fn] of Object.entries(feature[kind] ?? {})) entries.push([kind, slot, fn]);

    const missingSlots = [...new Set(entries.map((e) => e[1]))].filter((s) => !api.slots.includes(s));
    const missingHost = feature.host.filter((h) => !api.host.includes(h));
    const claimed = entries
      .filter(([kind, slot]) => kind !== "value" && taken.has(`${kind}:${slot}`))
      .map(([kind, slot]) => `${kind} ${slot}`);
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
      if (kind === "value") {
        const links = values.get(slot);
        if (links) {
          links.push({ feature: feature.name, fn: fn as Callback });
          continue;
        }
        values.set(slot, [{ feature: feature.name, fn: fn as Callback }]);
      }
      taken.add(`${kind}:${slot}`);
      order.push([feature.name, kind, slot, fn]);
    }
  }
  for (const [feature, kind, slot, fn] of order) {
    const links = kind === "value" ? (values.get(slot) as Link[]) : undefined;
    api.add(feature, kind, slot, links && links.length > 1 ? chain(api, slot, links) : fn);
  }
}
