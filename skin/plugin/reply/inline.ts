import type { ElementTable, RenderElement, TextProps } from "claude-code";
import type { Token } from "marked";
import { color, css, parseColor } from "../../src/tokens/color.ts";
import { kindOf } from "../../src/features/reply/syntax.ts";
import { colorOf, swatchInk } from "../../src/features/reply/swatch.ts";
import { widthOf } from "../../src/text/cells.ts";
import type { PluginOptions } from "../../src/plugin/build.ts";

const hex = "#(?:[a-f\\d]{8}|[a-f\\d]{6}|[a-f\\d]{3,4})(?![\\w-])";
const channel = "\\d{1,3}(?:\\.\\d+)?%?";
const rgb = "rgba?\\(\\s*" + channel + "(?:(?:\\s*,\\s*|\\s+)" + channel + "){2}(?:\\s*[,/]\\s*" + channel + ")?\\s*\\)";
const path = "(?:\\.\\.?/|~/|/)?(?:[\\w.@+-]+/)*[\\w@+-]+\\.[\\w.-]*[\\w-]";
const spans = new RegExp("(?<![\\w&#/])(?:" + hex + "|" + rgb + "|" + path + ")|(?<!\\S)\\(|\\)|\\n", "gi");
const whole = new RegExp("^(?:" + hex + "|" + rgb + ")$", "i");
const dark = parseColor(color.swatchDark)!;
const light = parseColor(color.swatchLight)!;
const kinds = {
  flag: color.inlineFlag,
  command: color.inlineCommand,
  function: color.codeFunction,
  type: color.codeType,
  constant: color.codeNumber,
};

export function tint(hex: string, muted = false) {
  const channels = parseColor(hex);
  if (!channels) return hex;
  return (
    "#" +
    channels
      .map((c) => {
        const dim = Math.round(c * 0.85);
        return (muted ? Math.round(dim * 0.7 + 128 * 0.3 * 0.85) : dim).toString(16).padStart(2, "0");
      })
      .join("")
  );
}

export interface Run {
  text: string;
  style: TextProps;
  href?: string;
}

// Keep styles separate from the text until wrapping and table layout are
// complete. A link or an inline color no longer disables the surrounding prose.
export function inline(tokens: Token[], opts: PluginOptions, base: TextProps, lead = false): Run[] {
  const enabled = (key: string) => !opts.disabled.includes(key);
  const tiers = enabled("textTiers");
  const map = opts.icons;
  const runs: Run[] = [];
  let aside = 0;
  function add(text: string, style: TextProps, href?: string) {
    if (!text) return;
    const prev = runs.at(-1);
    if (prev && prev.style === style && prev.href === href) prev.text += text;
    else runs.push({ text, style, href });
  }
  function span(value: string, code: boolean, style: TextProps) {
    const literal = code ? value.trim() : value;
    const swatch = enabled("colorSwatch") && whole.test(literal) && (code || !/^#\d{3,4}$/.test(literal)) && colorOf(literal);
    if (swatch) {
      add(" " + literal + " ", {
        backgroundColor: css(swatch),
        color: swatchInk(swatch, dark, light) === dark ? color.swatchDark : color.swatchLight,
      });
      return;
    }
    const name = value.split("/").pop()?.toLowerCase();
    const ext = name?.split(".").pop();
    const id =
      map &&
      name &&
      name.includes(".") &&
      !/\s/.test(value) &&
      (map.fileNames[name] ??
        (ext &&
          (value.includes("/") || (code && !["log", "env", "key", "config", "test"].includes(ext))) &&
          map.fileExtensions[ext]));
    const icon = enabled("flow") && id && map?.icons[id];
    if (icon) {
      add(String.fromCodePoint(icon[0]) + "  ", { color: tint(icon[1]) });
      add(value, { color: tint(icon[1], true) });
      return;
    }
    if (!code) return add(value, style);
    const kind = enabled("codeKinds") && kindOf(value);
    if (kind === "command") {
      const command = { color: kinds.command };
      for (const part of value.split(/( +)/)) add(part, kindOf(part) === "flag" ? { color: kinds.flag } : command);
    } else add(value, { color: kind ? kinds[kind] : tiers ? color.textBright : "text" });
  }
  function tone(style: TextProps) {
    if (!tiers || style.bold) return style;
    if (aside || style.italic) return { ...style, color: color.textDim, italic: true };
    return lead ? { ...style, color: color.textBright } : style;
  }
  function visit(parts: Token[], style: TextProps, depth: number) {
    if (depth > 10) throw new Error("Nested formatting");
    for (const t of parts) {
      if (t.type === "codespan") span(t.text, true, style);
      else if (t.type === "br") {
        add("\n", style);
        lead = false;
        aside = 0;
      } else if (t.type === "escape") add(t.text, tone(style));
      else if (t.type === "strong" || t.type === "em" || t.type === "del") {
        const change =
          t.type === "strong"
            ? { bold: true, color: tiers ? color.textBright : "text" }
            : t.type === "em"
              ? { italic: true }
              : { strikethrough: true };
        visit(t.tokens!, { ...style, ...change }, depth + 1);
      } else if (t.type === "link" && /^https?:\/\/[^\s\x00-\x1f\x7f]+$/i.test(t.href) && t.href.length <= 2048) {
        // Keep the destination visible even when the label says something else.
        const parts = t.tokens ?? [];
        const labeled = parts.length && t.text !== t.href;
        const dest = labeled && tiers ? { color: color.textDim, italic: true } : style;
        if (labeled) {
          visit(parts, style, depth + 1);
          add(" (", dest);
        }
        add(t.href, dest, t.href);
        if (labeled) add(")", dest);
      } else if (t.type === "text" && !t.tokens) {
        const value: string = t.text;
        let end = 0;
        for (const m of value.matchAll(spans)) {
          add(value.slice(end, m.index), tone(style));
          const part = m[0];
          if (part === "(") aside++;
          if (part === "\n") {
            lead = false;
            aside = 0;
          }
          span(part, false, tone(style));
          if (part === ")" && aside) aside--;
          end = m.index + part.length;
        }
        add(value.slice(end), tone(style));
      } else throw new Error("Use native inline markup");
    }
  }
  visit(tokens, base, 0);
  return runs;
}

// Break at spaces across style boundaries. Insert only presentation newlines,
// preserving explicit line breaks, inline spacing and link destinations.
export function hang(runs: Run[], width: number): Run[] {
  if (width < 9) return runs;
  const text = runs.map((r) => (r.style.backgroundColor ? r.text.replaceAll(" ", "\u00a0") : r.text)).join("");
  if (widthOf(text) <= width || text.includes("\t")) return runs;
  const breaks = new Set<number>();
  // The native skin reserves two columns on every row of a wrapping
  // line, including its first. Leave lines which already fit alone.
  for (const line of text.matchAll(/[^\n]+/g)) {
    if (widthOf(line[0]) <= width) continue;
    let used = 0;
    for (const part of line[0].matchAll(/ +|[^ ]+/gu)) {
      const word = part[0];
      if (word[0] === " ") {
        used += word.length;
        continue;
      }
      const size = widthOf(word);
      if (used && used + size > width - 2) {
        breaks.add(line.index + part.index - 1);
        used = 0;
      }
      used += size;
    }
  }
  let offset = 0;
  return runs.map((r) => {
    const start = offset;
    offset += r.text.length;
    return { ...r, text: r.text.replace(/ /g, (_, index: number) => (breaks.has(start + index) ? "\n  " : " ")) };
  });
}

export function drawRuns({ Text, Link }: ElementTable<"terminal">, runs: Run[]): RenderElement[] {
  // Claude appends the target to custom link labels on terminals without OSC 8.
  return runs.map(({ text, style, href }) => Text({ ...style, children: href ? Link({ href }) : text }));
}
