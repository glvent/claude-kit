// Captures every scene on the patched binary and on the newest plugin build,
// and compares each with its committed reference. The bundle and the plugin are
// built from this checkout into a temp folder, so the live install stays as is.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isAotBuild } from "../../../src/aot.ts";
import { versionOf } from "../install/swap.ts";
import type { Paths } from "../paths.ts";
import { optionsFor, plugin } from "../plugin/build.ts";
import { latestInstalled } from "../plugin/launch.ts";
import { compare, format, parse, screenOf } from "../snap/compare.ts";
import { scenes, sessions, type Scene } from "../snap/scenes.ts";
import { seedSessions } from "../snap/session.ts";
import { type Shot, sheet } from "../snap/sheet.ts";
import { snap } from "../snap/snap.ts";
import { color, parseColor } from "../tokens/color.ts";
import { build } from "./build.ts";

export type ScreensFlags = { binary?: string; update?: boolean; sheet?: string; scenes: string[] };

type Log = (line: string) => void;
type Target = { version: string; binary: string; args: string[]; home: string };

const SIZES = [
  { cols: 120, rows: 40 },
  { cols: 80, rows: 24 },
];
const AT_ONCE = 4;
const BRANCH = "main";

/** tweakcc settings with the tokens' own colors, so personal settings never reach a reference. */
function config() {
  const rgb = (c: string) => `rgb(${parseColor(c)?.join(",")})`;
  const highlighter = (name: string, regex: string, token: string, styling: string[]) => ({
    name,
    regex,
    regexFlags: "g",
    format: "{MATCH}",
    styling,
    foregroundColor: rgb(token),
    backgroundColor: null,
    enabled: true,
  });
  return {
    settings: {
      misc: { autoClosePairs: true, hideStartupBanner: true, hideStartupClawd: true },
      themes: [{ id: "dark", colors: { [color.codePanel]: "rgb(65,60,65)" } }],
      inputPatternHighlighters: [
        highlighter("Slash commands", "(?<=^|\\s)/[a-zA-Z][\\w:-]*(?![\\w:-]|\\.\\w|/)", color.commandName, ["bold"]),
        highlighter("File mentions", "(?<=^|\\s)@[\\w./~-]+", color.fileMention, []),
        highlighter("URLs", "https?://\\S+", color.url, ["underline"]),
      ],
    },
  };
}

/** `paths` with everything a build reads from or writes to tweakcc's folder moved under `root`. */
function isolate(paths: Paths, root: string): Paths {
  const tweakcc = path.join(root, "tweakcc");
  const home = path.join(tweakcc, "claude-skin");
  fs.mkdirSync(path.join(tweakcc, "flow-icons"), { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.copyFileSync(path.join(paths.legacyDir, "flow-map.json"), path.join(tweakcc, "flow-icons/map.json"));
  const tweakccConfig = path.join(tweakcc, "config.json");
  fs.writeFileSync(tweakccConfig, JSON.stringify(config()));
  return { ...paths, tweakcc, home, tweakccConfig, bundle: path.join(home, "bundle.cjs") };
}

async function prepare(paths: Paths, root: string, binary: string): Promise<Target> {
  const version = await versionOf(binary);
  if (await isAotBuild(binary))
    return { version, binary, home: paths.home, args: ["--plugin-dir", await plugin(paths, path.join(root, `plugin-${version}`), optionsFor(paths))] };
  const lines: string[] = [];
  if ((await build(paths, { log: (l) => lines.push(l) })) !== 0) throw new Error(lines.join("\n"));
  return { version, binary, home: paths.home, args: [] };
}

async function pool<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await run(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return out;
}

function pick(names: string[]): Scene[] {
  const unknown = names.filter((n) => !scenes.some((s) => s.name === n));
  if (unknown.length) throw new Error(`no scene ${unknown.join(", ")}; there are ${scenes.map((s) => s.name).join(", ")}`);
  return names.length ? scenes.filter((s) => names.includes(s.name)) : scenes;
}

export async function screens(paths: Paths, flags: ScreensFlags, log: Log): Promise<number> {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-screens-")));
  // Both builds read the terminal from it for the background the fades blend toward.
  const terminal = process.env.TERM_PROGRAM;
  delete process.env.TERM_PROGRAM;
  try {
    const wanted = pick(flags.scenes);
    const binaries = flags.binary
      ? [path.resolve(flags.binary)]
      : [...new Set([paths.binary, latestInstalled(path.join(os.homedir(), ".local/share/claude/versions"))])];
    const isolated = isolate(paths, root);
    const cwd = path.join(root, "demo");
    execFileSync("git", ["init", "-q", "-b", BRANCH, cwd]);

    const jobs = [];
    for (const binary of binaries) {
      const target = await prepare(isolated, root, binary);
      const seed = path.join(root, `seed-${target.version}`);
      seedSessions(seed, sessions, { cwd, version: target.version, branch: BRANCH });
      for (const size of SIZES) for (const scene of wanted) jobs.push({ target, seed, size, scene });
    }

    const shots = await pool(jobs, async ({ target, seed, size, scene }) => {
      const result = await snap({
        binary: target.binary,
        args: [...target.args, ...(scene.resume ? ["--resume", scene.resume] : [])],
        ...size,
        cwd,
        seed,
        until: scene.until,
        keys: scene.keys,
        ...(scene.sweeps && { restMs: 2000 }),
        env: {
          CLAUDE_SKIN: "1",
          CLAUDE_SKIN_HOME: target.home,
          TWEAKCC_CONFIG_DIR: isolated.tweakcc,
          TWEAKCC_SKIN_BRANCH: BRANCH,
          // Nothing listens there: a capture must not depend on the network.
          ANTHROPIC_BASE_URL: "http://127.0.0.1:9",
        },
      });
      const name = `${target.version} ${scene.name} ${size.cols}x${size.rows}`;
      if (result.meta.untilMs === null) throw new Error(`${name} never showed "${scene.until}":\n${result.text.join("\n")}`);
      const file = path.join(paths.repo, "src/snap/screens", target.version, `${scene.name}-${size.cols}.json`);
      return { name, file, scene, size, version: target.version, screen: screenOf(result) };
    });

    let differ = 0;
    const page: Shot[] = [];
    for (const { name, file, scene, size, version, screen } of shots) {
      const before = fs.existsSync(file) ? parse(fs.readFileSync(file, "utf8")) : undefined;
      const changes = before ? compare(before, screen) : [];
      page.push({
        scene: scene.name,
        title: scene.title,
        size: `${size.cols} columns`,
        version,
        screen,
        ...(before && changes.length && { before }),
      });
      if (before && !changes.length) continue;
      differ++;
      log(before ? `${name}: ${changes.length} rows differ` : `${name}: no reference`);
      for (const c of changes) log(`  row ${c.row} ${c.kind}\n    - ${c.before}\n    + ${c.after}`);
      if (flags.update) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, format(screen));
      }
    }
    if (flags.sheet) {
      fs.writeFileSync(flags.sheet, sheet(page));
      log(`screens: wrote ${flags.sheet}`);
    }
    log(`screens: ${shots.length} captured, ${differ} ${flags.update ? "saved" : "differ"}`);
    return differ && !flags.update ? 1 : 0;
  } catch (e) {
    log(`claude-skin screens: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  } finally {
    if (terminal !== undefined) process.env.TERM_PROGRAM = terminal;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
