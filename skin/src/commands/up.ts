import type { Paths } from "../paths.ts";
import { builtFingerprint, bundleFingerprint } from "./build.ts";
import { matchesStamp, patchFingerprint, readState } from "../install/state.ts";

type Log = (line: string) => void;

/**
 * `up` runs between a /reload's exit and its relaunch, so its lines are the
 * whole of what that shell shows. `build` and `apply` keep their plain lines
 * for direct use; `up` collects those and prints one row per step, the label
 * column aligned and skipped features nested under the step:
 *
 *   ✓ bundle    rebuilt · 60ms
 *   ✓ patches   applied · 18.2s
 *     ! tidyTools  anchor not found
 *
 * A blank line sets the block apart from Claude Code's exit text above it and
 * the resumed session below it. Nothing is printed when nothing was stale.
 */
export type Style = { color: boolean; tty: boolean };

const sgr = (style: Style, code: string, s: string) => (style.color ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (st: Style, s: string) => sgr(st, "2", s);
const SEP = " · ";
const LABEL = 8;
/** Where a row's text starts: indent, mark, space, label, two spaces. */
const TEXT_COL = 2 + 1 + 1 + LABEL + 2;

const marks = { ok: ["✓", "32"], warn: ["!", "33"], fail: ["✗", "31"], wait: ["…", "2"] } as const;
type Mark = keyof typeof marks;

/** `  ✓ label     text · details`, the label padded so every row's text lines up. */
const row = (st: Style, mark: Mark, label: string, text: string, details: string[] = []) => {
  const [glyph, code] = marks[mark];
  const tail = details.length ? dim(st, SEP + details.join(SEP)) : "";
  return `  ${sgr(st, code, glyph)} ${label.padEnd(LABEL)}  ${text}${tail}`;
};
/** A problem under a step: `    ! name  reason`, names padded to `width`. */
const sub = (st: Style, name: string, reason: string, width: number) =>
  `    ${sgr(st, marks.warn[1], marks.warn[0])} ${reason ? `${name.padEnd(width)}  ${dim(st, reason)}` : name}`;
/** A line of an error, under its row's text. */
const detail = (st: Style, line: string) => `${" ".repeat(TEXT_COL)}${dim(st, line)}`;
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
    const built = /^claude-skin: built .* \([\d.]+ KB, (\d+) ms\)$/.exec(line);
    const failed = /^claude-skin: build failed: (.*)$/.exec(line);
    if (built) out.push(row(st, "ok", "bundle", "rebuilt", [`${built[1]}ms`]));
    else if (failed) out.push(row(st, "fail", "bundle", "build failed"), ...explain(st, failed[1] as string));
    else rest.push(line);
  }
  if (code !== 0 && !out.length) out.push(row(st, "fail", "bundle", "build failed"));
  return [...out, ...rest.map((l) => detail(st, tidy(l)))];
}

/** `summarize`'s lines as rows: the result first, then what it skipped or warned about, nested under it. */
export function styleApply(lines: string[], st: Style): string[] {
  const head: string[] = [];
  const skipped: [string, string][] = [];
  const warnings: string[] = [];
  for (const line of lines) {
    const done = /^claude-skin: \d+\/\d+ features, \d+ modules? changed, installed in ([\d.]+s)$/.exec(line);
    const failed = /^claude-skin: failed: (.*)$/.exec(line);
    const skip = /^skipped ([^:]+): (.*)$/.exec(line);
    if (done) head.push(row(st, "ok", "patches", "applied", [done[1] as string]));
    else if (failed) head.push(row(st, "fail", "patches", "failed", ["the UI is unpatched"]), ...explain(st, failed[1] as string));
    else if (skip) skipped.push([skip[1] as string, skip[2] as string]);
    else warnings.push(tidy(line.replace(/^claude-skin: /, "")));
  }
  const width = Math.max(0, ...skipped.map(([name]) => name.length));
  return [
    ...head,
    ...skipped.map(([name, reason]) => sub(st, name, reason, width)),
    ...warnings.map((w) => sub(st, w, "", 0)),
  ];
}

export const PATCHING = "applying";

/** Color only on a terminal, and never under NO_COLOR. */
export function defaultStyle(): Style {
  const tty = Boolean(process.stdout.isTTY);
  return { tty, color: tty && !process.env.NO_COLOR };
}

/** Runs on every /reload, so the up-to-date path imports nothing heavy. */
export async function up(paths: Paths, opts: { log: Log; style?: Style }): Promise<number> {
  const st = opts.style ?? defaultStyle();
  // The blank line above comes with the first row, so an up-to-date run prints nothing.
  let opened = false;
  const log = (line: string) => {
    if (!opened) {
      opened = true;
      opts.log("");
    }
    opts.log(line);
  };
  const close = (code: number) => {
    if (opened) opts.log("");
    return code;
  };
  const state = readState(paths);
  if (state.held) {
    log(row(st, "warn", "patches", "held by `claude-skin restore`", ["run `claude-skin apply` to patch again"]));
    return close(0);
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
    return close(buildFailed ? 1 : 0);
  log(dim(st, row({ ...st, color: false }, "wait", "patches", PATCHING, ["about 20s"])));
  const { apply } = await import("./apply.ts");
  const lines: string[] = [];
  const code = await apply(paths, { strict: false, out: null, log: (l) => lines.push(l) });
  const rows = styleApply(lines, st);
  // On a terminal the result takes the place of the waiting row.
  if (st.tty && rows.length) rows[0] = `\x1b[1A\x1b[2K${rows[0]}`;
  for (const l of rows) log(l);
  return close(code === 0 && buildFailed ? 1 : code);
}
