import fs from "node:fs";
import path from "node:path";

export type Theme = { name: string; colors: Record<string, string> };

const readJson = (file: string): unknown => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** `<claudeDir>/settings.json` `.theme`; for `custom:<x>`, colors are `.overrides` of `<claudeDir>/themes/<x>.json`. Any other theme, or a missing or malformed file, gives `colors: {}`; a missing settings.json gives `name: ""`. */
export function activeTheme(claudeDir: string): Theme {
  const settings = readJson(path.join(claudeDir, "settings.json"));
  const name = isObject(settings) && typeof settings.theme === "string" ? settings.theme : "";
  if (!name.startsWith("custom:")) return { name, colors: {} };
  const id = name.slice("custom:".length);
  // The name is a file name, never a path.
  if (id === "" || id.includes("/") || id.includes("\\") || id.includes("..")) return { name, colors: {} };
  const file = readJson(path.join(claudeDir, "themes", `${id}.json`));
  const overrides = isObject(file) ? file.overrides : undefined;
  const colors: Record<string, string> = {};
  if (isObject(overrides)) for (const [k, v] of Object.entries(overrides)) if (typeof v === "string") colors[k] = v;
  return { name, colors };
}
