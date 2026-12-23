import type { Paths } from "../paths.ts";
import { apply } from "./apply.ts";

/** Exercise the same combined apply and smoke test without changing the installation. */
export async function check(paths: Paths, opts: { binary: string | null; log: (line: string) => void }): Promise<number> {
  return apply(paths, { strict: true, out: null, log: opts.log }, opts.binary ?? paths.baseBin);
}
