import type { Paths } from "../paths.ts";
import { invoke } from "./apply.ts";

export async function restore(paths: Paths, opts: { log: (line: string) => void }): Promise<number> {
  try {
    opts.log(invoke(paths, ["--restore"]).trim());
    return 0;
  } catch (error) {
    opts.log(String(error));
    return 1;
  }
}
