import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import xterm from "@xterm/headless";
import type { Terminal as TerminalType } from "@xterm/headless";

// CommonJS: Node cannot take named imports from it.
const { Terminal } = xterm;
type Term = TerminalType;
import { versionOf } from "../install/swap.ts";
import { prepare } from "./env.ts";
import { decodeKeys, frameOf } from "./frame.ts";

export type SnapOptions = {
  binary: string;
  args?: string[];
  cols?: number;
  rows?: number;
  /** Cap for each wait phase. */
  waitMs?: number;
  /** The screen is settled after this long with no output. */
  settleMs?: number;
  /** Wait for this text on screen before the first settle. */
  until?: string;
  /** Each is sent once the screen has settled, then it settles again. */
  keys?: string[];
  /** Merged over the default settings.json. */
  settings?: Record<string, unknown>;
  /** A directory copied into the config dir before launch. */
  seed?: string;
  /** Default: an empty dir in the snap root. */
  cwd?: string;
  /** Keep the snap root instead of deleting it. */
  keep?: boolean;
};

export type Run = {
  t: string;
  fg?: string;
  bg?: string;
  bold?: true;
  dim?: true;
  italic?: true;
  underline?: true;
  inverse?: true;
  strike?: true;
};

export type SnapResult = {
  meta: {
    cols: number;
    rows: number;
    bytes: number;
    firstPaintMs: number | null;
    untilMs: number | null;
    exit: "ctrl-c" | "sigterm" | "sigkill" | "exited";
    root: string | null;
  };
  text: string[];
  runs: Run[][];
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// pnpm drops the exec bit of node-pty's spawn helper, and spawn then fails with posix_spawnp.
function fixSpawnHelper(require: NodeJS.Require): void {
  const pkg = path.dirname(require.resolve("node-pty/package.json"));
  const helper = path.join(pkg, "prebuilds", `${process.platform}-${process.arch}`, "spawn-helper");
  try {
    if ((fs.statSync(helper).mode & 0o111) !== 0o111) fs.chmodSync(helper, 0o755);
  } catch {
    // No prebuilt helper for this platform: node-pty built from source and needs no fix.
  }
}

export async function snap(opts: SnapOptions): Promise<SnapResult> {
  const cols = opts.cols ?? 120;
  const rows = opts.rows ?? 40;
  const waitMs = opts.waitMs ?? 20000;
  const settleMs = opts.settleMs ?? 1500;
  const require = createRequire(import.meta.url);
  fixSpawnHelper(require);
  const pty = require("node-pty") as typeof import("node-pty");

  const version = await versionOf(opts.binary);
  const prep = prepare(opts, version);
  const t0 = Date.now();
  const term: Term = new Terminal({ cols, rows, allowProposedApi: true });
  let bytes = 0;
  let lastOutput = t0;
  let firstPaintMs: number | null = null;
  let untilMs: number | null = null;
  let exited = false;
  const text = () => frameOf(term).text;

  try {
    const child = pty.spawn(opts.binary, opts.args ?? [], {
      name: "xterm-256color",
      cols,
      rows,
      cwd: prep.cwd,
      env: prep.env,
    });
    child.onExit(() => {
      exited = true;
    });
    // The app waits on cursor-position and device-attribute queries.
    term.onData((d) => {
      if (!exited) child.write(d);
    });
    child.onData((data) => {
      bytes += data.length;
      lastOutput = Date.now();
      term.write(data, () => {
        if (firstPaintMs === null && text().some((l) => l.trim() !== "")) firstPaintMs = Date.now() - t0;
        if (opts.until !== undefined && untilMs === null && text().some((l) => l.includes(opts.until as string)))
          untilMs = Date.now() - t0;
      });
    });

    const flush = () => new Promise<void>((r) => term.write("", r));
    // Settled: output has been quiet for settleMs. Gives up at waitMs, and when the child exits.
    const settle = async () => {
      const start = Date.now();
      lastOutput = start;
      while (!exited && Date.now() - start < waitMs && Date.now() - lastOutput < settleMs) await sleep(50);
      await flush();
    };

    if (opts.until !== undefined) {
      const start = Date.now();
      while (!exited && untilMs === null && Date.now() - start < waitMs) await sleep(50);
    }
    await settle();
    for (const k of opts.keys ?? []) {
      if (exited) break;
      child.write(decodeKeys(k));
      await settle();
    }
    const { text: lines, runs } = frameOf(term);

    // Leave the way a user would: a kill skips the app's exit hook, and the
    // next start then counts it as a failed fullscreen boot.
    const gone = async (ms: number) => {
      const end = Date.now() + ms;
      while (!exited && Date.now() < end) await sleep(25);
      return exited;
    };
    let exit: SnapResult["meta"]["exit"] = "exited";
    if (!exited) {
      const interrupt = async () => {
        child.write("\x03");
        await sleep(150);
        if (!exited) child.write("\x03");
      };
      await interrupt();
      exit = "ctrl-c";
      // An open picker takes the first pair to close, so the app needs a second.
      if (!(await gone(1500))) await interrupt();
      if (!(await gone(3000))) {
        child.kill("SIGTERM");
        exit = "sigterm";
        if (!(await gone(3000))) {
          child.kill("SIGKILL");
          exit = "sigkill";
          await gone(2000);
        }
      }
    }

    return {
      meta: { cols, rows, bytes, firstPaintMs, untilMs, exit, root: opts.keep ? prep.root : null },
      text: lines,
      runs,
    };
  } finally {
    term.dispose();
    if (!opts.keep) fs.rmSync(prep.root, { recursive: true, force: true });
  }
}
