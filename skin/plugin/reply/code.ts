import type { ElementTable, RenderElement } from "claude-code";
import hljs from "highlight.js";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { widthOf } from "../../src/text/cells.ts";
import { cut, moreLines } from "../../src/features/tidy/fold.ts";
import type { markdownOptions } from "./prose.ts";

const palette = new Map<string, string>();
for (const [ink, keys] of [
  [color.codeKeyword, "keyword operator meta-keyword meta.keyword variable.language"],
  [color.codeString, "string char meta-string meta.string addition"],
  [color.codeNumber, "number literal symbol bullet variable.constant"],
  [color.codeFunction, "function title.function title section"],
  [color.codeType, "type class title.class"],
  [color.codeBuiltin, "built_in"],
  [color.codeProperty, "property attr attribute"],
  [color.codeRegexp, "regexp"],
  [color.codeTag, "name tag selector-tag deletion"],
  [color.codeComment, "comment doctag quote meta"],
  [color.codePlain, "subst params"],
] as const)
  for (const key of keys.split(" ")) palette.set(key, ink);

interface Scope {
  scope?: string;
  children: (Scope | string)[];
}

// A hook's entire response must fit in 100,000 serialized characters.
// Collapse unstyled scopes and fall back to Code before exhausting it.
function themed({ Text }: ElementTable<"terminal">, source: string, language: string) {
  if (source.length > 24000 || !language) return;
  const grammar = language.toLowerCase() === "luau" ? "lua" : language;
  if (!hljs.getLanguage(grammar)) return;
  try {
    const result = hljs.highlight(source, { language: grammar });
    const root = (result._emitter as unknown as { root: Scope }).root;
    let plain = "";
    let count = 0;
    const draw = (node: Scope | string, depth: number): (RenderElement | string)[] => {
      if (typeof node === "string") {
        plain += node;
        return [node];
      }
      if (depth > 12 || ++count > 850) throw new Error("Use native code renderer");
      const children = node.children.flatMap((child) => draw(child, depth + 1));
      const scope = node.scope ?? "";
      const color = palette.get(scope);
      const italic = ["comment", "doctag", "quote", "emphasis"].includes(scope);
      if (!color && !italic && scope !== "strong" && depth) return children;
      return [Text({ color, ...(italic && { italic }), ...(scope === "strong" && { bold: true }), children })];
    };
    const tree = draw(root, 0);
    if (plain === source && JSON.stringify(tree).length < 76000) return tree[0] as RenderElement;
  } catch {
    return;
  }
}

export function panel(
  ui: ElementTable<"terminal">,
  source: string,
  language: string,
  width: number,
  opts: ReturnType<typeof markdownOptions>,
  expanded: boolean,
  toggle: () => void,
  key = "code-fold",
) {
  const { Box, Text, Button, Code } = ui;
  const { hidden, text: folded } = cut(source, Math.max(8, width - 2 * space.codePanelPadX));
  const text = (hidden && !expanded ? folded : source).replace(/\n+$/, "");
  const visible = text.split("\n");
  const digits = String(visible.length).length;
  const numbers =
    visible.length >= space.codeNumberedLines &&
    visible.every((line) => !line.includes("\t") && widthOf(line) + digits + 1 <= width - 2 * space.codePanelPadX);
  const painted = !opts.disabled.includes("codeTheme") && themed(ui, text, language);
  const code =
    painted && numbers
      ? Box({
          children: [
            Text({
              color: color.codeLineNumber,
              children: visible.map((_, i) => String(i + 1).padStart(digits) + " ").join("\n"),
            }),
            Box({ flexShrink: 1, children: painted }),
          ],
        })
      : painted || Code({ source: text, language, ...(numbers && { startLine: 1 }) });
  const label = language && Text({ color: color.codeLabel, children: language });
  const hint = expanded ? "fold" : moreLines(hidden);
  const arrow = expanded ? glyph.codeOpen : glyph.codeFolded;
  // A terminal Button accepts a card of Box and Text, but rejects Code.
  // Its focus bar occupies the panel's left padding. The floating hint
  // belongs outside the card so hovering never reflows the code.
  if (hidden && painted) {
    return Box({
      key,
      children: [
        Box({
          alignSelf: "flex-start",
          paddingRight: space.codePanelPadX,
          backgroundColor: opts.background,
          hover: { backgroundColor: color.promptBackgroundHover },
          children: Button({
            key,
            label: hint,
            plain: true,
            onPress: toggle,
            children: Box({ flexDirection: "column", children: label ? [label, code] : [code] }),
          }),
        }),
        Box({
          position: "absolute",
          bottom: 0,
          right: 1,
          display: "none",
          hover: { display: "flex" },
          backgroundColor: color.promptBackgroundHover,
          children: Button({
            key: key + "-hint",
            plain: true,
            onPress: toggle,
            children: [
              Text({ color: color.foldDim, children: " " + arrow + " " }),
              Text({ color: color.foldDim, children: hint + " " }),
            ],
          }),
        }),
      ],
    });
  }
  return Box({
    flexDirection: "column",
    alignSelf: "flex-start",
    paddingX: space.codePanelPadX,
    backgroundColor: opts.background,
    children: [
      ...(hidden > 0
        ? [
            Button({
              key,
              plain: true,
              onPress: toggle,
              children: Text({
                color: color.codeLabel,
                children: (language ? language + "  " : "") + arrow + " " + hint,
              }),
            }),
          ]
        : label
          ? [label]
          : []),
      code,
    ],
  });
}
