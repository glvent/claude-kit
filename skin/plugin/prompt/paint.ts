// Colors and icons painted over the text in the input box.
import type { PromptDecoration } from "claude-code";
import { compileRules, highlights } from "../../src/plugin/input.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { tint } from "../reply/inline.ts";
import { enabled, opts } from "../shared.ts";

export const rules = compileRules(opts.highlights);

export function decorate(text: string): PromptDecoration[] {
  const runs = highlights(text, rules);
  const map = opts.icons;
  if (map && enabled("flowMentions"))
    for (const run of runs) {
      if (text[run.start] !== "@") continue;
      const name = text
        .slice(run.start + 1, run.end)
        .split("/")
        .pop()
        ?.toLowerCase();
      if (!name) continue;
      const id = map.fileNames[name] ?? map.fileExtensions[name.split(".").pop()!];
      const entry = id && map.icons[id];
      if (entry) run.color = tint(entry[1]);
    }
  const base: PromptDecoration[] = [];
  const backgroundColor = enabled("promptBar") ? color.promptBackground : undefined;
  if (text && backgroundColor) base.push({ start: 0, end: text.length, backgroundColor });
  return [...base, ...runs];
}

export function modeIcon(mode: string): PromptDecoration[] {
  const icon = Object.hasOwn(glyph.mode, mode) ? glyph.mode[mode as keyof typeof glyph.mode] : undefined;
  return icon
    ? [
        {
          start: 0,
          end: 0,
          virtualText: icon + " ",
          color: color.promptChevron,
          ...(enabled("promptBar") && { backgroundColor: color.promptBackground }),
        },
      ]
    : [];
}
