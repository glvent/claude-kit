import fs from "node:fs";
import type { Paths } from "../paths.ts";

export type SnapFlags = {
  binary?: string;
  cols?: number;
  rows?: number;
  keys?: string[];
  until?: string;
  wait?: number;
  settle?: number;
  settings?: string;
  seed?: string;
  cwd?: string;
  keep?: boolean;
  json?: boolean;
  out?: string;
};

export async function snapCommand(paths: Paths, flags: SnapFlags, log: (line: string) => void): Promise<number> {
  try {
    const settings = flags.settings === undefined ? undefined : JSON.parse(flags.settings);
    if (settings !== undefined && (settings === null || typeof settings !== "object" || Array.isArray(settings)))
      throw new Error("--settings must be a JSON object");
    const { snap } = await import("../snap/snap.ts");
    const result = await snap({
      binary: flags.binary ?? paths.binary,
      cols: flags.cols,
      rows: flags.rows,
      keys: flags.keys,
      until: flags.until,
      waitMs: flags.wait,
      settleMs: flags.settle,
      settings,
      seed: flags.seed,
      cwd: flags.cwd,
      keep: flags.keep,
    });
    const output = flags.json ? JSON.stringify(result, null, 2) : result.text.join("\n");
    if (flags.out) fs.writeFileSync(flags.out, output + "\n");
    else log(output);
    return 0;
  } catch (e) {
    log(`claude-skin snap: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}
