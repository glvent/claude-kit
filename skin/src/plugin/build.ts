import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import type { Paths } from "../paths.ts";
import { skinSettings } from "../settings.ts";
import { compileRules, type Highlight } from "./input.ts";

export type PluginOptions = {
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

// Only drawing options are compiled into the mod. Never copy a user's full
// config, prompts, paths or credentials into the hook sandbox.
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
    disabled,
    foldPrompts,
    images: images !== false,
    highlights,
    autoClose: settings.misc?.autoClosePairs === true,
    hideLogo: settings.misc?.hideStartupBanner === true || settings.misc?.hideStartupClawd === true,
    icons: icons && { icons: icons.icons, fileNames: icons.fileNames, fileExtensions: icons.fileExtensions },
  };
}

export async function plugin(paths: Paths, dir: string, options = optionsFor(paths)) {
  const result = await build({
    entryPoints: [path.join(paths.repo, "plugin/register.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2023",
    write: false,
    minify: false,
    charset: "utf8",
    define: {
      __OPTIONS__: JSON.stringify(options),
      "process.env.TERM_PROGRAM": JSON.stringify(process.env.TERM_PROGRAM ?? ""),
    },
  });
  const source = result.outputFiles[0]!.text;
  const write = (file: string, content: string) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) return;
    const tmp = target + "." + process.pid + ".tmp";
    fs.writeFileSync(tmp, content, { mode: 0o600 });
    fs.renameSync(tmp, target);
  };
  write("hooks/register.js", source);
  write("hooks/hooks.json", JSON.stringify({ modules: ["./register.js"] }));
  write(
    ".claude-plugin/plugin.json",
    JSON.stringify({ name: "tweakcc-skin", description: "Local tweakcc terminal styling", version: "1.0.0" }),
  );
  return dir;
}
