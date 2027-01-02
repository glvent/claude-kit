import type { Paths } from "./paths.ts";
import type { SnapFlags } from "./commands/snap.ts";
import type { ScreensFlags } from "./commands/screens.ts";
import type { PreviewFlags } from "./commands/preview.ts";
import type { NewKind } from "./commands/new.ts";
import type { FindFlags } from "./commands/find.ts";

type Log = (line: string) => void;

/** The command functions, so tests can dispatch without running the engine. */
export type Commands = {
  launch(paths: Paths, args: string[], err: Log): Promise<number>;
  apply(paths: Paths, opts: { strict: boolean; out: string | null; log: Log }): Promise<number>;
  build(paths: Paths, opts: { log: Log }): Promise<number>;
  up(paths: Paths, opts: { log: Log }): Promise<number>;
  check(paths: Paths, opts: { binary: string | null; log: Log }): Promise<number>;
  restore(paths: Paths, opts: { log: Log }): Promise<number>;
  sync(paths: Paths, opts: { dryRun: boolean; log: Log }): Promise<number>;
  snap(paths: Paths, flags: SnapFlags, log: Log): Promise<number>;
  screens(paths: Paths, flags: ScreensFlags, log: Log): Promise<number>;
  doctor(paths: Paths, opts: { log: Log }): Promise<number>;
  scaffold(paths: Paths, opts: { kind: NewKind; name: string; anchor: string | null; log: Log }): Promise<number>;
  preview(paths: Paths, flags: PreviewFlags, log: Log): Promise<number>;
  find(paths: Paths, flags: FindFlags, log: Log): Promise<number>;
};

export type Env = { paths: () => Paths; commands: Commands; out: Log; err: Log };

const USAGE = `usage: tweakcc skin <command> [flags]

commands:
  run [--binary <path>] [--filter] [--] [args] run Claude Code with plugin styling
    --filter                        experimental fullscreen prompt cleanup for 2.1.357
  apply [--strict] [--out <path>]   patch the installed binary, or write a patched copy to <path>
  build                             bundle the features into bundle.cjs
  up                                build and apply only what is stale
  check [--binary <path>]           test native patches or the AOT plugin in isolation
  restore                           restore stock Claude Code and hold it
  sync [--dry-run]                  write the tokens to tweakcc's config.json and tokens.sh
  snap [flags]                      capture a frame of the Claude Code screen
    --binary <path>  --cols <n>  --rows <n>  --keys <string> (repeatable)
    --until <text>  --wait <ms>  --settle <ms>  --settings <json>
    --seed <dir>  --cwd <dir>  --keep  --json  --out <file>
  screens [scene...] [--update] [--sheet <file>] [--binary <path>]
                                    compare each screen with its saved reference on both versions
    --update                        save what was captured as the reference
    --sheet <file>                  write the screens to one HTML page
  doctor                            report the runtime, bundle, last apply, literals, status line colors and runtime log
  find <text>... [--in <chunk>] [--chars <n>]
                                    print the stock function around each text, found in any module;
                                    look a function up by name with 'function <name>(';
                                    --chars is the most to print of one function, 12000 by default
  new <kind> <name> [--anchor <text>]
                                    scaffold a feature, component or slot group with its test;
                                    a slot group needs --anchor, stock text its fixture is cut around
  preview <Component> [--props <json>] [--cols <n>] [--rows <n>] [--wait <ms>]
                                    draw a component here with the active theme's colors

  -h, --help                        print this help`;

class UsageError extends Error {}

type Spec = { bool?: string[]; value?: string[]; repeat?: string[] };

/** Flags are `--name`; values follow as the next argument. */
function parseFlags(args: string[], spec: Spec): Map<string, string[] | true> {
  const found = new Map<string, string[] | true>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (spec.bool?.includes(a)) found.set(a, true);
    else if (spec.value?.includes(a) || spec.repeat?.includes(a)) {
      const v = args[++i];
      if (v === undefined) throw new UsageError(`${a} needs a value`);
      const prev = found.get(a);
      if (Array.isArray(prev)) {
        if (!spec.repeat?.includes(a)) throw new UsageError(`${a} given twice`);
        prev.push(v);
      } else found.set(a, [v]);
    } else throw new UsageError(a.startsWith("-") ? `unknown flag ${a}` : `unexpected argument ${a}`);
  }
  return found;
}

const one = (m: Map<string, string[] | true>, k: string): string | undefined => {
  const v = m.get(k);
  return Array.isArray(v) ? (v[0] as string) : undefined;
};

function int(m: Map<string, string[] | true>, k: string): number | undefined {
  const s = one(m, k);
  if (s === undefined) return undefined;
  const n = Number(s);
  if (!Number.isInteger(n) || n <= 0) throw new UsageError(`${k} needs a positive integer, got ${s}`);
  return n;
}

export async function run(argv: string[], env: Env): Promise<number> {
  const [cmd, ...rest] = argv;
  if (cmd === undefined || cmd === "--help" || cmd === "-h" || cmd === "help") {
    env.out(USAGE);
    return 0;
  }
  try {
    const wantsHelp = rest.includes("--help") || rest.includes("-h");
    if (wantsHelp && ["apply", "build", "up", "check", "restore", "snap", "screens", "sync", "doctor", "find", "new", "preview"].includes(cmd)) {
      env.out(USAGE);
      return 0;
    }
    switch (cmd) {
      case "run":
        if (rest[0] === "--binary" && !rest[1]) throw new UsageError("--binary needs a value");
        return await env.commands.launch(env.paths(), rest, env.err);
      case "apply": {
        const f = parseFlags(rest, { bool: ["--strict"], value: ["--out"] });
        return await env.commands.apply(env.paths(), {
          strict: f.has("--strict"),
          out: one(f, "--out") ?? null,
          log: env.out,
        });
      }
      case "build":
        parseFlags(rest, {});
        return await env.commands.build(env.paths(), { log: env.out });
      case "up":
        parseFlags(rest, {});
        return await env.commands.up(env.paths(), { log: env.out });
      case "check": {
        const f = parseFlags(rest, { value: ["--binary"] });
        return await env.commands.check(env.paths(), { binary: one(f, "--binary") ?? null, log: env.out });
      }
      case "restore":
        parseFlags(rest, {});
        return await env.commands.restore(env.paths(), { log: env.out });
      case "sync": {
        const f = parseFlags(rest, { bool: ["--dry-run"] });
        return await env.commands.sync(env.paths(), { dryRun: f.has("--dry-run"), log: env.out });
      }
      case "snap": {
        const f = parseFlags(rest, {
          bool: ["--keep", "--json"],
          value: ["--binary", "--cols", "--rows", "--until", "--wait", "--settle", "--settings", "--seed", "--cwd", "--out"],
          repeat: ["--keys"],
        });
        const keys = f.get("--keys");
        const flags: SnapFlags = {
          binary: one(f, "--binary"),
          cols: int(f, "--cols"),
          rows: int(f, "--rows"),
          keys: Array.isArray(keys) ? keys : undefined,
          until: one(f, "--until"),
          wait: int(f, "--wait"),
          settle: int(f, "--settle"),
          settings: one(f, "--settings"),
          seed: one(f, "--seed"),
          cwd: one(f, "--cwd"),
          keep: f.has("--keep") || undefined,
          json: f.has("--json") || undefined,
          out: one(f, "--out"),
        };
        return await env.commands.snap(env.paths(), flags, env.out);
      }
      case "screens": {
        const named = rest.findIndex((a) => a.startsWith("-"));
        const names = named < 0 ? rest : rest.slice(0, named);
        const f = parseFlags(rest.slice(names.length), { bool: ["--update"], value: ["--sheet", "--binary"] });
        const flags: ScreensFlags = { scenes: names, binary: one(f, "--binary"), sheet: one(f, "--sheet"), update: f.has("--update") || undefined };
        return await env.commands.screens(env.paths(), flags, env.out);
      }
      case "doctor":
        parseFlags(rest, {});
        return await env.commands.doctor(env.paths(), { log: env.out });
      case "find": {
        const named = rest.findIndex((a) => a.startsWith("--"));
        const texts = named < 0 ? rest : rest.slice(0, named);
        if (texts.length === 0 || texts.includes("")) throw new UsageError("find needs text to look for");
        const f = parseFlags(rest.slice(texts.length), { value: ["--in", "--chars"] });
        return await env.commands.find(env.paths(), { texts, in: one(f, "--in"), chars: int(f, "--chars") }, env.out);
      }
      case "new": {
        const [kind, name, ...more] = rest;
        if (kind !== "feature" && kind !== "component" && kind !== "slot")
          throw new UsageError(`new needs a kind: feature, component or slot${kind === undefined ? "" : `, got ${kind}`}`);
        if (name === undefined || name.startsWith("-")) throw new UsageError(`new ${kind} needs a name`);
        const f = parseFlags(more, { value: ["--anchor"] });
        const anchor = one(f, "--anchor") ?? null;
        if (kind === "slot" && anchor === null) throw new UsageError("new slot needs --anchor <text>, stock text to cut its fixture around");
        if (kind !== "slot" && anchor !== null) throw new UsageError("--anchor is for new slot only");
        return await env.commands.scaffold(env.paths(), { kind, name, anchor, log: env.out });
      }
      case "preview": {
        const [name, ...more] = rest;
        if (name === undefined || name.startsWith("-")) throw new UsageError("preview needs a component name");
        const f = parseFlags(more, { value: ["--props", "--cols", "--rows", "--wait"] });
        return await env.commands.preview(
          env.paths(),
          { name, props: one(f, "--props"), cols: int(f, "--cols"), rows: int(f, "--rows"), wait: int(f, "--wait") },
          env.out,
        );
      }
      default:
        throw new UsageError(`unknown command ${cmd}`);
    }
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    env.err(`claude-skin: ${e.message}`);
    env.err(USAGE);
    return 2;
  }
}

export async function main(argv: string[]): Promise<number> {
  // Imports stay lazy: `claude-skin up` runs on every /reload and must not load the engine.
  const lazy = <F extends (...args: never[]) => Promise<number>>(
    load: () => Promise<Record<string, unknown>>,
    key: string,
  ) => (async (...args: unknown[]) => ((await load())[key] as (...a: unknown[]) => Promise<number>)(...args)) as unknown as F;
  const { resolvePaths } = await import("./paths.ts");
  return run(argv, {
    paths: () => resolvePaths(),
    commands: {
      launch: lazy(() => import("./plugin/launch.ts"), "launch"),
      apply: lazy(() => import("./commands/apply.ts"), "apply"),
      build: lazy(() => import("./commands/build.ts"), "build"),
      up: lazy(() => import("./commands/up.ts"), "up"),
      check: lazy(() => import("./commands/check.ts"), "check"),
      restore: lazy(() => import("./commands/restore.ts"), "restore"),
      sync: lazy(() => import("./commands/sync.ts"), "sync"),
      snap: lazy(() => import("./commands/snap.ts"), "snapCommand"),
      screens: lazy(() => import("./commands/screens.ts"), "screens"),
      doctor: lazy(() => import("./commands/doctor.ts"), "doctor"),
      scaffold: lazy(() => import("./commands/new.ts"), "scaffold"),
      preview: lazy(() => import("./commands/preview.ts"), "preview"),
      find: lazy(() => import("./commands/find.ts"), "find"),
    },
    out: (line) => process.stdout.write(line + "\n"),
    err: (line) => process.stderr.write(line + "\n"),
  });
}
