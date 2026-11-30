import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";
import { renderCells, renderTokens } from "../sync/tidy.ts";
import { renderShell } from "../sync/shell.ts";
import { activeTheme } from "../sync/theme.ts";
import { syncConfig } from "../sync/tweakcc.ts";
import { color } from "../tokens/color.ts";
import { glyph } from "../tokens/glyph.ts";

type Log = (line: string) => void;

const read = (file: string): string | null => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

/** Through a temp file in the same directory, so a reader never sees half a file. */
function writeAtomic(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

const stamp = (d: Date): string => d.toISOString().replace(/[-:]/g, "").slice(0, 15);

export async function sync(paths: Paths, opts: { dryRun: boolean; log: Log }): Promise<number> {
  const { dryRun, log } = opts;
  let failed = false;
  const report = (file: string, state: string) => log(`sync: ${file}: ${state}`);
  const written = dryRun ? "would write" : "written";

  /** Writes `text` when it differs and reports the file; returns whether it differs. */
  const put = (file: string, text: string): boolean => {
    const differs = read(file) !== text;
    if (differs && !dryRun) writeAtomic(file, text);
    report(file, differs ? written : "unchanged");
    return differs;
  };
  const target = (file: string, work: () => void) => {
    try {
      work();
    } catch (e) {
      failed = true;
      report(file, `failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const theme = activeTheme(paths.claudeDir);

  if (!fs.existsSync(paths.tidyHooks)) {
    report(paths.tidyHooks, "skipped (no tidy mod)");
  } else {
    target(path.join(paths.tidyHooks, "tokens.gen.ts"), () => put(path.join(paths.tidyHooks, "tokens.gen.ts"), renderTokens({ color, glyph })));
    target(path.join(paths.tidyHooks, "cells.ts"), () => {
      const source = fs.readFileSync(path.join(paths.repo, "src/text/cells.ts"), "utf8");
      put(path.join(paths.tidyHooks, "cells.ts"), renderCells(source));
    });
  }

  target(paths.tweakccConfig, () => {
    const text = read(paths.tweakccConfig);
    if (text === null) return report(paths.tweakccConfig, "skipped (no config.json)");
    const result = syncConfig(text, { color, glyph }, theme);
    if (result.changes.length > 0) {
      for (const c of result.changes) log(`  ${c.field}: ${c.before} -> ${c.after}`);
      if (!dryRun) {
        fs.copyFileSync(paths.tweakccConfig, path.join(paths.tweakcc, `config.before-veneer-${stamp(new Date())}.json`));
        writeAtomic(paths.tweakccConfig, result.text);
      }
    }
    report(paths.tweakccConfig, result.changes.length > 0 ? written : "unchanged");
    if (result.changes.length > 0 && !dryRun) log("sync: run `tweakcc --apply` so the binary takes the new config");
    for (const f of result.unresolved) log(`  ${f}: left as is, the active theme has no value for its token`);
  });

  target(paths.tokensSh, () => put(paths.tokensSh, renderShell(color, theme)));

  return failed ? 1 : 0;
}
