import type { ElementTable, RenderElement } from "claude-code";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import typescript from "highlight.js/lib/languages/typescript";
import { color } from "../src/tokens/color.ts";
import { glyph } from "../src/tokens/glyph.ts";
import { space } from "../src/tokens/space.ts";
import { widthOf } from "../src/text/cells.ts";
import { MAX_FOLDED_LINES, moreLines } from "../src/features/tidy/fold.ts";

const languages = { javascript, typescript, bash, json, python };
const palette = new Map<string, string>();
for (const [ink, keys] of [
  [color.codeKeyword, "keyword operator meta.keyword variable.language"],
  [color.codeString, "string char meta.string addition"],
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

// Use the pinned highlighter's scope tree only for small blocks. Keep the
// native renderer for unrecognized grammars, long output and large trees.
function themed({ Text }: ElementTable<"terminal">, source: string, language: string) {
  if (source.length > 3500 || !language) return;
  if (!hljs.listLanguages().length) for (const [name, grammar] of Object.entries(languages)) hljs.registerLanguage(name, grammar);
  if (!hljs.getLanguage(language)) return;
  try {
    const result = hljs.highlight(source, { language });
    const root = (result._emitter as unknown as { root: Scope }).root;
    let plain = "";
    let count = 0;
    const draw = (node: Scope | string, depth: number): RenderElement | string => {
      if (typeof node === "string") {
        plain += node;
        return node;
      }
      if (++count > 180 || depth > 6) throw new Error("Use native code renderer");
      return Text({
        color: palette.get(node.scope ?? ""),
        italic: node.scope === "comment",
        children: node.children.map((child) => draw(child, depth + 1)),
      });
    };
    const tree = draw(root, 0);
    if (plain === source) return tree;
  } catch {
    return;
  }
}

export function panel(
  ui: ElementTable<"terminal">,
  source: string,
  language: string,
  width: number,
  theme: boolean,
  expanded: boolean,
  toggle: () => void,
  key = "code-fold",
) {
  const { Box, Text, Button, Code } = ui;
  const lines = source.replace(/\n$/, "").split("\n");
  const hidden = lines.length - MAX_FOLDED_LINES;
  const visible = hidden > 0 && !expanded ? lines.slice(0, MAX_FOLDED_LINES) : lines;
  const text = visible.join("\n");
  const digits = String(visible.length).length;
  const numbers =
    visible.length >= space.codeNumberedLines &&
    visible.every((line) => !line.includes("\t") && widthOf(line) + digits + 1 <= width - 2 * space.codePanelPadX);
  const painted = theme && themed(ui, text, language);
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
  return Box({
    flexDirection: "column",
    alignSelf: "flex-start",
    paddingX: space.codePanelPadX,
    backgroundColor: color.codePanel,
    children: [
      ...(hidden > 0
        ? [
            Button({
              key,
              plain: true,
              onPress: toggle,
              children: Text({
                color: color.codeLabel,
                children:
                  (language ? language + "  " : "") +
                  (expanded ? glyph.codeOpen + " fold" : glyph.codeFolded + " " + moreLines(hidden)),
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
