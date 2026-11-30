import { resolveColor } from "../tokens/color.ts";
import type { Theme } from "./theme.ts";

export type FieldChange = { field: string; before: string; after: string };
export type ConfigSync = { text: string; changes: FieldChange[]; unresolved: string[] };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const HIGHLIGHTERS: [name: string, role: string][] = [
  ["Slash commands", "commandName"],
  ["File mentions", "fileMention"],
  ["URLs", "url"],
];

export function syncConfig(
  text: string,
  tokens: { color: Record<string, string>; glyph: { sentPrompt: string } },
  theme: Theme,
): ConfigSync {
  const config: unknown = JSON.parse(text);
  if (JSON.stringify(config, null, 2) !== text) {
    throw new Error("config.json is not formatted as tweakcc writes it; not touching it");
  }
  const changes: FieldChange[] = [];
  const unresolved: string[] = [];
  const settings = isObject(config) && isObject(config.settings) ? config.settings : undefined;
  if (!settings) return { text, changes, unresolved };

  const rgb = (role: string) => resolveColor(tokens.color[role] as string, theme.colors);
  const set = (target: Json, key: string, field: string, after: string | undefined) => {
    if (after === undefined) return void unresolved.push(field);
    const before = target[key];
    if (before === after) return;
    changes.push({ field, before: String(before), after });
    target[key] = after;
  };
  const css = (c: [number, number, number] | undefined) => (c ? `rgb(${c.join(",")})` : undefined);

  if (Array.isArray(settings.inputPatternHighlighters)) {
    for (const [name, role] of HIGHLIGHTERS) {
      const entry = settings.inputPatternHighlighters.find((h) => isObject(h) && h.name === name);
      if (isObject(entry)) set(entry, "foregroundColor", `inputPatternHighlighters["${name}"].foregroundColor`, css(rgb(role)));
    }
  }
  if (isObject(settings.inputBox)) {
    set(settings.inputBox, "chevronIdleThemeColor", "inputBox.chevronIdleThemeColor", css(rgb("promptChevron")));
    set(settings.inputBox, "cursorColor", "inputBox.cursorColor", css(rgb("promptCursor")));
  }
  if (isObject(settings.userMessageDisplay)) {
    const c = rgb("sentPromptChevron");
    // Written with a literal backslash-x1b: tweakcc turns it into the ESC byte.
    const format = c && ` \\x1b[38;2;${c.join(";")}m${tokens.glyph.sentPrompt}\\x1b[39m {} `;
    set(settings.userMessageDisplay, "format", "userMessageDisplay.format", format);
  }
  if (changes.length === 0) return { text, changes, unresolved };
  return { text: JSON.stringify(config, null, 2), changes, unresolved };
}
