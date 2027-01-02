// Syntax colors. `codeTheme` colors a fenced code block in a reply by
// highlight.js scope, in place of stock's handful of basic terminal colors.
// `codeKinds` colors an inline code span by what it holds: a shell command, a
// flag, a function call, a type or a constant. Tool output, light themes and
// any span another feature already drew keep their look.
import { color, parseColor, type Rgb } from "../../tokens/color.ts";
import type { BundleFeature } from "../feature.ts";

const ESC = "\x1b";
const FG_END = `${ESC}[39m`;
const ITALIC = `${ESC}[3m`;
const ITALIC_END = `${ESC}[23m`;
const open = (hex: string): string => `${ESC}[38;2;${(parseColor(hex) as Rgb).join(";")}m`;

type Style = (text: string) => string;

/**
 * A style that colors `text` with `hex`. A nested style's color ends with the
 * default-color code, so this one opens its own again after each, as chalk does.
 */
export const paint = (hex: string, opts: { italic?: boolean } = {}): Style => {
  const start = open(hex);
  return (text) => {
    if (!text) return text;
    const body = `${start}${text.replaceAll(FG_END, FG_END + start)}${FG_END}`;
    return opts.italic ? `${ITALIC}${body.replaceAll(ITALIC_END, ITALIC_END + ITALIC)}${ITALIC_END}` : body;
  };
};

/** The scope map for a fenced block: highlight.js scope names to styles. A scope with no entry falls back to its parent. */
export const scopes = (): Map<string, Style> => {
  const keyword = paint(color.codeKeyword);
  const string = paint(color.codeString);
  const number = paint(color.codeNumber);
  const fn = paint(color.codeFunction);
  const type = paint(color.codeType);
  const builtin = paint(color.codeBuiltin);
  const property = paint(color.codeProperty);
  const tag = paint(color.codeTag);
  const comment = paint(color.codeComment, { italic: true });
  const plain = paint(color.codePlain);
  return new Map<string, Style>([
    ["keyword", keyword],
    ["operator", keyword],
    ["meta-keyword", keyword],
    ["meta.keyword", keyword],
    ["string", string],
    ["meta-string", string],
    ["meta.string", string],
    ["char", string],
    ["number", number],
    ["literal", number],
    ["symbol", number],
    ["bullet", number],
    ["function", fn],
    ["title.function", fn],
    ["title", fn],
    ["section", fn],
    ["type", type],
    ["class", type],
    ["title.class", type],
    ["built_in", builtin],
    ["property", property],
    ["attr", property],
    ["attribute", property],
    ["variable.language", keyword],
    ["variable.constant", number],
    ["regexp", paint(color.codeRegexp)],
    ["name", tag],
    ["tag", tag],
    ["selector-tag", tag],
    ["deletion", tag],
    ["addition", string],
    ["comment", comment],
    ["doctag", comment],
    ["quote", comment],
    ["meta", paint(color.codeComment)],
    ["subst", plain],
    ["params", plain],
    ["emphasis", (s) => `${ITALIC}${s}${ITALIC_END}`],
    ["strong", (s) => `${ESC}[1m${s}${ESC}[22m`],
  ]);
};

type ThemeCtx = { language: string; fence: boolean; light: boolean };

/** A fenced code block in a reply, colored by highlight.js scope. */
export const codeTheme = (): BundleFeature => {
  let made: Map<string, Style> | undefined;
  return {
    name: "codeTheme",
    host: [],
    value: {
      "code.theme": (stock, ctx) => {
        const { fence, light } = ctx as ThemeCtx;
        if (!fence || light) return stock;
        made ??= scopes();
        return made;
      },
    },
  };
};

// An SGR sequence or an OSC sequence such as a hyperlink.
const ESCAPES = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const strip = (s: string): string => s.replace(ESCAPES, "");

export type Kind = "command" | "flag" | "function" | "type" | "constant";

const FLAG = /^--?[A-Za-z][\w-]*(?:=\S*)?$/;
const CALL = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\(.*\)$/;
const CONSTANT = /^(?:[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|[A-Z]{2,}[0-9]*|\d[\d_.]*)$/;
const TYPE = /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)*$/;
// A program name then arguments, optionally after a "$ " or "! " prompt. An
// argument that is a lone operator, as in `x = 1` or `a => b`, makes it code.
const COMMAND = /^(?:[$!] ?)?[a-z][\w.+-]+(?: +\S+)+$/;
const OPERATOR = / [=<>+*/%&|!-]+(?: |$)/;

/** What an inline code span holds, or undefined for anything else. */
export const kindOf = (text: string): Kind | undefined => {
  const t = text.trim();
  if (!t || t !== text) return undefined;
  if (FLAG.test(t)) return "flag";
  if (CALL.test(t)) return "function";
  if (CONSTANT.test(t)) return "constant";
  if (TYPE.test(t)) return "type";
  if (COMMAND.test(t) && !OPERATOR.test(t)) return "command";
  return undefined;
};

/** The span drawn by kind: a command's flags take the flag color, the rest the command color. */
export const drawKind = (text: string, kind: Kind): string => {
  switch (kind) {
    case "flag":
      return paint(color.inlineFlag)(text);
    case "function":
      return paint(color.codeFunction)(text);
    case "constant":
      return paint(color.codeNumber)(text);
    case "type":
      return paint(color.codeType)(text);
    case "command": {
      const command = paint(color.inlineCommand);
      const flag = paint(color.inlineFlag);
      return text
        .split(/( +)/)
        .map((part) => (FLAG.test(part) ? flag(part) : part.trim() ? command(part) : part))
        .join("");
    }
  }
};

/** Inline code colored by kind. A span another feature changed (a path's icon, a color swatch, a link) keeps that look. */
export const codeKinds = (): BundleFeature => ({
  name: "codeKinds",
  host: [],
  value: {
    "markdown.codespan": (stock, ctx) => {
      const { text, inLink } = ctx as { text: string; inLink: boolean };
      if (inLink || typeof stock !== "string" || strip(stock) !== text || stock.includes(`${ESC}]`) || /\x1b\[(?:4[0-9]|10[0-7]|48;)/.test(stock)) return stock;
      const kind = kindOf(text);
      return kind ? drawKind(text, kind) : stock;
    },
  },
});
