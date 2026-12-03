import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";

export function writeReport(file: string, report: Report): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
}

/** The reload mod shows this file as a toast with room for about five lines. */
export function writePatchError(paths: Paths, report: Report): void {
  const skipped = report.features.filter((f) => f.status === "skipped");
  let text: string | null = null;
  if (report.error) text = `claude-skin: ${report.error}`;
  else if (skipped.length > 0) {
    const lines = [`claude-skin skipped ${skipped.length} feature(s):`];
    for (const f of skipped.slice(0, 3)) lines.push(`  ${f.name}: ${f.reason ?? "skipped"}`);
    if (skipped.length > 3) lines.push(`  and ${skipped.length - 3} more`);
    text = lines.join("\n");
  }
  if (text === null) {
    fs.rmSync(paths.patchError, { force: true });
    return;
  }
  fs.mkdirSync(path.dirname(paths.patchError), { recursive: true });
  fs.writeFileSync(paths.patchError, text + "\n");
}

export function summarize(report: Report): string[] {
  const lines: string[] = [];
  for (const f of report.features)
    if (f.status === "skipped") lines.push(`skipped ${f.name}: ${f.reason ?? "skipped"}`);
  for (const w of report.warnings) lines.push(w);
  if (report.error) {
    lines.push(`claude-skin: failed: ${report.error}`);
    return lines;
  }
  const applied = report.features.filter((f) => f.status === "applied").length;
  const secs = (report.durationMs / 1000).toFixed(1);
  const tail =
    report.command === "check"
      ? `checked in ${secs}s`
      : report.out
        ? `wrote ${report.out}`
        : `installed in ${secs}s`;
  lines.push(`claude-skin: ${applied}/${report.features.length} features, ${report.changedModules.length} modules changed, ${tail}`);
  return lines;
}
