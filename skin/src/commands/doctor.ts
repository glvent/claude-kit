// One look at everything that decides what Claude Code draws: the runtime in
// the installed binary, the bundle, what the last apply skipped, the literal
// colors in the look, and what the runtime has logged since the install.
import fs from "node:fs";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";
import { bundleFit, readRuntime, type Embedded } from "../install/inspect.ts";
import { matchesStamp, patchFingerprint, readState } from "../install/state.ts";
import { scan } from "../lint/literals.ts";
import { ABI } from "../runtime/abi.ts";
import { isCurrentShell } from "../sync/shell.ts";
import { activeTheme } from "../sync/theme.ts";
import { color, fixedColors } from "../tokens/color.ts";
import { builtFingerprint, bundleFingerprint } from "./build.ts";

export type Level = "ok" | "note" | "warn" | "fail";
export type Finding = { level: Level; what: string; detail: string };

const ENTRY = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) /;
// Long stack traces would bury the rest; the log file has them whole.
const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 3)}...` : s);

/** runtime.log entries written at or after `sinceMs`, oldest first. A line without a timestamp continues the entry above it. */
export function logSince(file: string, sinceMs: number): { at: number; message: string }[] {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const entries: { at: number; message: string }[] = [];
  for (const line of text.split("\n")) {
    const m = ENTRY.exec(line);
    if (m) entries.push({ at: Date.parse(m[1] as string), message: line.slice(m[0].length) });
    else if (line && entries.length) (entries.at(-1) as { message: string }).message += `\n${line}`;
  }
  return entries.filter((e) => e.at >= sinceMs);
}

const readReport = (file: string): Report | null => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Report;
  } catch {
    return null;
  }
};

export async function diagnose(paths: Paths): Promise<Finding[]> {
  const out: Finding[] = [];
  const add = (level: Level, what: string, detail: string) => out.push({ level, what, detail });
  const state = readState(paths);

  // The binary and its runtime.
  let embedded: Embedded | null = null;
  try {
    embedded = readRuntime(paths.binary);
  } catch (e) {
    add("fail", "binary", `cannot read ${paths.binary}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (embedded === null && out.length === 0)
    add("fail", "binary", `${paths.binary} carries no claude-skin runtime, so no slot calls the bundle; run \`tweakcc --apply\``);
  else if (embedded && embedded.abi !== ABI)
    add("fail", "binary", `its runtime has ABI ${embedded.abi} and the repo has ${ABI}; run \`tweakcc --apply\``);
  else if (embedded) add("ok", "binary", `runtime ABI ${embedded.abi}, ${embedded.slots.length} slots, ${embedded.host.length} host bindings`);

  if (state.held) add("warn", "binary", "held at the base by `tweakcc --restore`; `tweakcc skin up` leaves it alone until `tweakcc --apply`");
  else if (embedded) {
    if (state.binary !== paths.binary || !(await matchesStamp(paths.binary, state.installed, { quick: true })))
      add("warn", "binary", "changed since the last combined apply; run `tweakcc skin up`");
    else if (state.patchFingerprint !== patchFingerprint(paths))
      add("warn", "binary", "the patch sources changed since the last apply; run `tweakcc skin up`");
  }

  // The bundle, and how it fits the binary.
  if (!fs.existsSync(paths.bundle)) add("fail", "bundle", `no bundle at ${paths.bundle}, so every slot draws stock; run \`tweakcc skin build\``);
  else {
    if (builtFingerprint(paths) !== bundleFingerprint(paths)) add("warn", "bundle", "older than its sources; run `tweakcc skin build`");
    if (embedded) {
      try {
        const fit = bundleFit(paths.bundle, embedded);
        if (fit.abi !== embedded.abi) add("fail", "bundle", `ABI ${fit.abi}, the binary's runtime has ${embedded.abi}, so it is not loaded; run \`tweakcc skin up\``);
        else {
          add("ok", "bundle", `${fit.registered.length} features register`);
          for (const line of fit.leftOut) add("warn", "bundle", line);
        }
      } catch (e) {
        add("fail", "bundle", `fails to load: ${clip(e instanceof Error ? e.message : String(e))}`);
      }
    }
  }

  // The last apply.
  const report = readReport(paths.reportJson);
  if (!report) add("note", "last run", `no report at ${paths.reportJson}`);
  else {
    const where = report.out ? ` to ${report.out}` : "";
    const when = `${report.command}${where} at ${report.at}`;
    if (report.error) add("fail", "last run", `${when} failed: ${report.error}`);
    else {
      const skipped = report.features.filter((f) => f.status === "skipped");
      const applied = report.features.length - skipped.length;
      add(skipped.length ? "warn" : "ok", "last run", `${when}: ${applied}/${report.features.length} features`);
      for (const warning of report.warnings) add("warn", "last run", warning);
      for (const f of skipped) add("warn", "last run", `skipped ${f.name}: ${f.reason ?? "skipped"}`);
    }
  }

  // Literal colors.
  const broken = scan(paths.repo);
  if (broken.length === 0) add("ok", "literals", "no color or glyph literals in components, features or the plugin");
  for (const b of broken) add("warn", "literals", b);
  const fixed = [...new Set(fixedColors)];
  if (fixed.length) add("note", "tokens", `${fixed.length} fixed colors no theme key covers: ${fixed.join(", ")}`);

  // The status line's copy of the tokens.
  const shell = fs.existsSync(paths.tokensSh) ? fs.readFileSync(paths.tokensSh, "utf8") : null;
  if (shell === null) add("note", "status line", `no colors at ${paths.tokensSh}; run \`tweakcc skin sync\``);
  else if (isCurrentShell(shell, color, activeTheme(paths.claudeDir))) add("ok", "status line", "its colors match the tokens");
  else add("warn", "status line", "its colors differ from the tokens; run `tweakcc skin sync`");

  // The runtime log since the install. "Left out" lines are skipped: the bundle
  // check above works them out for this binary, and the log also holds them
  // for every other binary that ran, such as one that `tweakcc skin screens` draws.
  const since = state.installed?.mtimeMs ?? 0;
  const logged = logSince(paths.runtimeLog, since).filter((e) => !/^feature \S+ left out;/.test(e.message));
  if (logged.length === 0) add("ok", "runtime log", "nothing logged since the install");
  else {
    add("warn", "runtime log", `${logged.length} entries since the install, in ${paths.runtimeLog}; the latest:`);
    for (const e of logged.slice(-3)) add("warn", "runtime log", clip(e.message.split("\n")[0] as string));
  }
  return out;
}

export async function doctor(paths: Paths, opts: { log: (line: string) => void }): Promise<number> {
  const found = await diagnose(paths);
  for (const f of found) opts.log(`${f.level} ${f.what}: ${f.detail}`);
  const fails = found.filter((f) => f.level === "fail").length;
  const warns = found.filter((f) => f.level === "warn").length;
  opts.log(`tweakcc skin: ${fails} failed, ${warns} warnings`);
  return fails ? 1 : 0;
}
