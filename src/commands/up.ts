import type { Paths } from "../paths.ts";
import { builtFingerprint, bundleFingerprint } from "./build.ts";
import { matchesStamp, patchFingerprint, readState } from "../install/state.ts";

type Log = (line: string) => void;

/**
 * `up` runs between a /reload's exit and its relaunch, so its lines are the
 * whole of what that shell shows. `build` and `apply` keep their plain lines
 * for direct use; `up` collects those and prints each step as one row:
 *
 *   ✓ bundle rebuilt · 107.6 KB · 60 ms
 *   ✓ patched Claude Code · 58/58 features · 12 modules · 18.2s
 *   ! skipped tidyTools · anchor not found
 */
export type Style = { color: boolean; tty: boolean };

const sgr = (style: Style, code: string, s: string) => (style.color ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (st: Style, s: string) => sgr(st, "2", s);
const SEP = " · ";

const row = (st: Style, mark: string, code: string, head: string, details: string[] = []) =>
  `  ${sgr(st, code, mark)} ${head}${details.length ? dim(st, SEP + details.join(SEP)) : ""}`;
const ok = (st: Style, head: string, details?: string[]) => row(st, "✓", "32", head, details);
const warn = (st: Style, head: string, details?: string[]) => row(st, "!", "33", head, details);
const fail = (st: Style, head: string, details?: string[]) => row(st, "✗", "31", head, details);
const detail = (st: Style, line: string) => `    ${dim(st, line)}`;
const home = process.env.HOME;
const tidy = (s: string) => (home ? s.replaceAll(home, "~") : s);
/** An error message as dim lines under its row, one sentence each, paths from ~. */
const explain = (st: Style, msg: string) =>
  tidy(msg)
    .split(/(?<=[.;])\s+(?=[A-Z`])/)
    .map((l) => detail(st, l));

/** `build`'s plain lines as rows. */
export function styleBuild(lines: string[], code: number, st: Style): string[] {
  const out: string[] = [];
  const rest: string[] = [];
  for (const line of lines) {
    const built = /^claude-skin: built .* \(([\d.]+ KB), (\d+ ms)\)$/.exec(line);
    const failed = /^claude-skin: build failed: (.*)$/.exec(line);
    if (built) out.push(ok(st, "bundle rebuilt", [built[1] as string, built[2] as string]));
    else if (failed) out.push(fail(st, "bundle build failed"), ...explain(st, failed[1] as string));
    else rest.push(line);
  }
  if (code !== 0 && !out.length) out.push(fail(st, "bundle build failed"));
  return [...out, ...rest.map((l) => detail(st, tidy(l)))];
}

/** `summarize`'s lines as rows: the result first, then what it skipped or warned about. */
export function styleApply(lines: string[], st: Style): string[] {
  const head: string[] = [];
  const notes: string[] = [];
  for (const line of lines) {
    const done = /^claude-skin: (\d+\/\d+) features, (\d+) modules? changed, installed in ([\d.]+s)$/.exec(line);
    const failed = /^claude-skin: failed: (.*)$/.exec(line);
    const skipped = /^skipped ([^:]+): (.*)$/.exec(line);
    if (done) head.push(ok(st, "patched Claude Code", [`${done[1]} features`, `${done[2]} modules`, done[3] as string]));
    else if (failed) head.push(fail(st, "patching failed", ["the UI is unpatched"]), ...explain(st, failed[1] as string));
    else if (skipped) notes.push(warn(st, `skipped ${skipped[1]}`, [skipped[2] as string]));
    else notes.push(warn(st, tidy(line.replace(/^claude-skin: /, ""))));
  }
  return [...head, ...notes];
}

export const PATCHING = "patching Claude Code";

/** Color only on a terminal, and never under NO_COLOR. */
export function defaultStyle(): Style {
  const tty = Boolean(process.stdout.isTTY);
  return { tty, color: tty && !process.env.NO_COLOR };
}

/** Runs on every /reload, so the up-to-date path imports nothing heavy. */
export async function up(paths: Paths, opts: { log: Log; style?: Style }): Promise<number> {
  const { log } = opts;
  const st = opts.style ?? defaultStyle();
  const state = readState(paths);
  if (state.held) {
    log(warn(st, "claude-skin is held by `claude-skin restore`", ["run `claude-skin apply` to patch again"]));
    return 0;
  }
  // A failed build must not stop the apply check; it only makes `up` fail at the end.
  let buildFailed = false;
  if (builtFingerprint(paths) !== bundleFingerprint(paths)) {
    const { build } = await import("./build.ts");
    const lines: string[] = [];
    const code = await build(paths, { log: (l) => lines.push(l) });
    buildFailed = code !== 0;
    for (const l of styleBuild(lines, code, st)) log(l);
  }
  if (
    state.binary === paths.binary &&
    state.patchFingerprint === patchFingerprint(paths) &&
    (await matchesStamp(paths.binary, state.installed, { quick: true }))
  )
    return buildFailed ? 1 : 0;
  log(`  ${dim(st, `… ${PATCHING}${SEP}about 20s`)}`);
  const { apply } = await import("./apply.ts");
  const lines: string[] = [];
  const code = await apply(paths, { strict: false, out: null, log: (l) => lines.push(l) });
  const rows = styleApply(lines, st);
  // On a terminal the result takes the place of the waiting row.
  if (st.tty && rows.length) rows[0] = `\x1b[1A\x1b[2K${rows[0]}`;
  for (const l of rows) log(l);
  return code === 0 && buildFailed ? 1 : code;
}
