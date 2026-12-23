import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import type { Paths } from "../paths.ts";
import { skinSettings } from "../settings.ts";
import { color, parseColor } from "../tokens/color.ts";
import { compileRules, type Highlight } from "./input.ts";

export type PluginOptions = {
  panelColors: Record<string, string>;
  disabled: string[];
  images: boolean;
  foldPrompts: boolean;
  autoClose: boolean;
  hideLogo: boolean;
  highlights: Highlight[];
  icons?: {
    icons: Record<string, [number, string]>;
    fileNames: Record<string, string>;
    fileExtensions: Record<string, string>;
  };
};

// Keep the full config, prompts and credentials out of the hook sandbox.
export function optionsFor(paths: Paths): PluginOptions {
  const { disabledFeatures: disabled, images } = skinSettings(paths);
  const { settings = {} } = fs.existsSync(paths.tweakccConfig) ? JSON.parse(fs.readFileSync(paths.tweakccConfig, "utf8")) : {};
  const highlights: Highlight[] = (settings.inputPatternHighlighters ?? []).map(
    ({ regex, regexFlags, foregroundColor, backgroundColor, styling, enabled }: Highlight) => ({
      regex,
      regexFlags,
      foregroundColor,
      backgroundColor,
      styling,
      enabled,
    }),
  );
  compileRules(highlights);
  const panelColors: Record<string, string> = {};
  for (const { id, colors } of settings.themes ?? []) {
    const value = colors?.[color.codePanel];
    if (/^(dark|light)(-daltonized)?$/.test(id) && typeof value === "string" && parseColor(value)) panelColors[id] = value;
  }
  const map = path.join(paths.tweakcc, "flow-icons", "map.json");
  const icons =
    (!disabled.includes("flowMentions") || !disabled.includes("flow")) && fs.existsSync(map)
      ? JSON.parse(fs.readFileSync(map, "utf8"))
      : undefined;
  let foldPrompts = true;
  try {
    const store = JSON.parse(fs.readFileSync(path.join(paths.home, "store.json"), "utf8"));
    foldPrompts = store.isFoldedByDefault !== false;
  } catch {
    // A missing or unreadable store has the native default.
  }
  return {
    panelColors,
    disabled,
    foldPrompts,
    images: images !== false,
    highlights,
    autoClose: settings.misc?.autoClosePairs === true,
    hideLogo: settings.misc?.hideStartupBanner === true || settings.misc?.hideStartupClawd === true,
    icons: icons && { icons: icons.icons, fileNames: icons.fileNames, fileExtensions: icons.fileExtensions },
  };
}

// Each hook module on 2.1.357 must fit in one MiB. Keep the pinned language
// library separate so the entry stays readable for Claude's hook validator.
let grammars: Promise<string> | undefined;
function highlighter() {
  return (grammars ??= build({
    stdin: { contents: 'export { default } from "highlight.js"', resolveDir: import.meta.dirname },
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2023",
    write: false,
    minify: true,
    charset: "utf8",
  }).then(({ outputFiles }) => outputFiles[0]!.text));
}

async function sourceFor(paths: Paths, options: PluginOptions, node: string) {
  const result = await build({
    absWorkingDir: paths.repo,
    entryPoints: [path.join(paths.repo, "plugin/register.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2023",
    write: false,
    minify: false,
    plugins: [
      {
        name: "local-grammars",
        setup(builder) {
          builder.onResolve({ filter: /^highlight\.js$/ }, () => ({ path: "./highlight.mjs", external: true }));
        },
      },
    ],
    charset: "utf8",
    define: {
      __OPTIONS__: JSON.stringify(options),
      __BRIDGE__: JSON.stringify([node, path.join(paths.repo, "src/plugin/bridge.ts")]),
      __CONFIG__: JSON.stringify([path.resolve(paths.tweakcc), path.resolve(paths.home)]),
      "process.env.TERM_PROGRAM": JSON.stringify(process.env.TERM_PROGRAM ?? ""),
    },
  });
  const files = { "hooks/highlight.mjs": await highlighter(), "hooks/register.js": result.outputFiles[0]!.text };
  for (const [name, source] of Object.entries(files)) {
    if (Buffer.byteLength(source) > 1024 * 1024) throw new Error(name + " exceeds Claude's 1 MiB hook module limit");
  }
  return files;
}

// The native reload watcher runs under its own Node installation. Compare
// with the launcher's path, but only ever execute the locally pinned bridge.
export async function pluginChanged(paths: Paths) {
  const expected = await sourceFor(paths, optionsFor(paths), process.env.TWEAKCC_SKIN_NODE || process.execPath);
  return Object.entries(expected).some(([name, content]) => {
    const file = path.join(paths.home, "plugin", name);
    return !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== content;
  });
}

export async function plugin(paths: Paths, dir: string, options = optionsFor(paths)) {
  const source = await sourceFor(paths, options, process.execPath);
  const write = (file: string, content: string) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) return;
    const tmp = target + "." + process.pid + ".tmp";
    fs.writeFileSync(tmp, content, { mode: 0o600 });
    fs.renameSync(tmp, target);
  };
  write("types/index.d.ts", fs.readFileSync(path.join(paths.repo, "plugin/state.d.ts"), "utf8"));
  for (const [name, content] of Object.entries(source)) write(name, content);
  write("hooks/hooks.json", JSON.stringify({ modules: ["./register.js"] }));
  write(
    ".claude-plugin/plugin.json",
    JSON.stringify({
      name: "tweakcc-skin",
      description: "Local tweakcc terminal styling",
      version: "1.0.0",
      types: "./types/index.d.ts",
    }),
  );
  return dir;
}
