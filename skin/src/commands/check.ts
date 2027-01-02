import path from "node:path";
import { isAotBuild } from "../../../src/aot.ts";
import type { Paths } from "../paths.ts";
import { apply } from "./apply.ts";

/** Exercise the same combined apply and smoke test without changing the installation. */
export async function check(paths: Paths, opts: { binary: string | null; out: string | null; log: (line: string) => void }): Promise<number> {
  if (opts.binary) {
    try {
      if (await isAotBuild(opts.binary)) {
        if (opts.out) throw new Error("--out needs a native build; this one takes the plugin");
        const { checkPlugin } = await import("../plugin/check.ts");
        return checkPlugin(paths, path.resolve(opts.binary), opts.log);
      }
    } catch (error) {
      opts.log("Could not check binary: " + (error instanceof Error ? error.message : String(error)));
      return 1;
    }
  }
  return apply(paths, { strict: true, out: opts.out, log: opts.log }, opts.binary ?? paths.baseBin);
}
