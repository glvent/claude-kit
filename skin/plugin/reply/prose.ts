import type { ElementTable, RenderElement, TextProps } from "claude-code";
import { Lexer, type Token, type Tokens } from "marked";
import { color } from "../../src/tokens/color.ts";
import { space } from "../../src/tokens/space.ts";
import { widthOf } from "../../src/text/cells.ts";
import type { PluginOptions } from "../../src/plugin/build.ts";
import { drawRuns, hang, inline, type Run } from "./inline.ts";
import { tableGlyph, quoteBar } from "../../src/tokens/markdown.ts";

type UI = ElementTable<"terminal">;

export function markdownOptions(opts: PluginOptions, theme: string) {
  const light = theme.startsWith("light");
  return {
    ...opts,
    disabled: light ? [...opts.disabled, "textTiers", "codeKinds", "codeTheme", "listMarker"] : opts.disabled,
    background: opts.panelColors[theme === "auto" ? "dark" : theme] ?? color.codePanel,
  };
}

function table(ui: UI, token: Tokens.Table, opts: PluginOptions, width: number) {
  const { Box, Text } = ui;
  const size = (cell: Run[]) => cell.reduce((n, r) => n + widthOf(r.text), 0);
  const rows = [token.header, ...token.rows].map((row) => row.map((cell) => inline(cell.tokens, opts, {})));
  const widths = token.header.map((_, i) => Math.max(...rows.map((row) => size(row[i]!))));
  // Claude handles tables requiring multiline cells or horizontal scrolling.
  if (
    widths.reduce((a, b) => a + b + 3, 1) > width ||
    rows.some((row) => row.some((cell) => cell.some((r) => /[\n\t]/.test(r.text))))
  ) {
    return ui.Markdown({ text: token.raw });
  }
  const border = (parts: string) =>
    Text({
      children: parts[0]! + widths.map((w) => tableGlyph.rule.repeat(w + 2)).join(parts[1]) + parts[2]!,
    });
  const lines = rows.map((row, i) => {
    const children: (string | RenderElement)[] = [tableGlyph.side];
    row.forEach((cell, j) => {
      const extra = widths[j]! - size(cell);
      const align = token.align[j];
      const left = align === "right" ? extra : align === "center" ? Math.floor(extra / 2) : 0;
      children.push(" ".repeat(left + 1), ...drawRuns(ui, cell), " ".repeat(extra - left + 1) + tableGlyph.side);
    });
    return Text({ children });
  });
  return Box({
    flexDirection: "column",
    children: [border(tableGlyph.top), lines[0]!, border(tableGlyph.middle), ...lines.slice(1), border(tableGlyph.bottom)],
  });
}

export function prose(
  ui: UI,
  text: string,
  first: boolean,
  opts: ReturnType<typeof markdownOptions>,
  width: number,
  fence: (token: Tokens.Code, index: number, columns: number) => RenderElement,
): RenderElement {
  const { Box, Text, Markdown } = ui;
  const enabled = (key: string) => !opts.disabled.includes(key);
  const tiers = enabled("textTiers");
  const body = tiers ? color.textBody : "text";
  const bright = tiers ? color.textBright : "text";
  const quote = tiers ? color.textDim : "text";
  let fenceIndex = 0;
  function blocks(tokens: Token[], columns: number, depth: number, quoted: boolean): RenderElement[] {
    if (depth > 5 || columns < 8) throw new Error("Use native block layout");
    const rows: RenderElement[] = [];
    for (const t of tokens) {
      try {
        if (t.type === "space") rows.push(Box({ height: 1 }));
        else if (t.type === "def") continue;
        else if (t.type === "code" && enabled("codePanel")) rows.push(fence(t as Tokens.Code, fenceIndex++, columns));
        else if (t.type === "paragraph" || t.type === "heading" || (t.type === "text" && t.tokens)) {
          const parts: Token[] = t.tokens!;
          const content = parts.filter((part) => part.type !== "text" || part.text.trim());
          const lone = content.length === 1 ? content[0] : undefined;
          if (enabled("codePanel") && lone?.type === "codespan" && lone.text.trim() && t.type === "paragraph" && !depth) {
            rows.push(
              Box({
                alignSelf: "flex-start",
                paddingX: space.codePanelPadX,
                backgroundColor: opts.background,
                children: Text({ children: lone.text }),
              }),
            );
            continue;
          }
          const style: TextProps =
            t.type === "heading"
              ? { color: bright, bold: true, italic: t.depth === 1, underline: t.depth <= 2 }
              : quoted
                ? { color: quote, italic: true }
                : { color: body };
          const runs = inline(parts, opts, style, first && !depth && !rows.length);
          rows.push(Text({ children: drawRuns(ui, enabled("hangingIndent") ? hang(runs, columns) : runs) }));
        } else if (t.type === "table") rows.push(table(ui, t as Tokens.Table, opts, columns));
        else if (t.type === "blockquote") {
          const inner = blocks(t.tokens!, columns - 2, depth + 1, true);
          rows.push(
            Box({
              flexDirection: "column",
              children: inner.map((child) =>
                Box({
                  children: [
                    Text({ color: quote, children: quoteBar + " " }),
                    Box({ flexDirection: "column", flexShrink: 1, children: child }),
                  ],
                }),
              ),
            }),
          );
        } else if (t.type === "list") {
          const list = t as Tokens.List;
          const items = list.items.map((item, i) => {
            const marker = list.ordered ? String(Number(list.start) + i) + ". " : "- ";
            const check = item.task ? (item.checked ? "[x] " : "[ ] ") : "";
            // Marked nests the checkbox inside the first paragraph in loose lists.
            const bodyTokens = item.tokens.filter((part) => part.type !== "checkbox");
            const head = bodyTokens[0];
            if (item.task && head?.type === "paragraph" && head.tokens?.[0]?.type === "checkbox") {
              bodyTokens[0] = { ...head, raw: head.raw.slice(head.tokens[0].raw.length), tokens: head.tokens.slice(1) };
            }
            const inner = blocks(bodyTokens, columns - marker.length - check.length, depth + 1, quoted);
            return Box({
              marginTop: list.loose && i ? 1 : 0,
              children: [
                Text({ color: !list.ordered && enabled("listMarker") ? color.listMarker : body, children: marker }),
                ...(check ? [Text({ color: body, children: check })] : []),
                Box({ flexShrink: 1, flexDirection: "column", children: inner }),
              ],
            });
          });
          rows.push(Box({ flexDirection: "column", children: items }));
        } else rows.push(Markdown({ text: t.raw }));
      } catch {
        // An unsupported inline element should not discard the styling of its siblings.
        rows.push(Markdown({ text: t.raw }));
      }
    }
    return rows;
  }
  if (width < 8 || text.length > 48000) return Markdown({ text });
  try {
    const tree = Box({ flexDirection: "column", children: blocks(Lexer.lex(text), width, 0, false) });
    if (JSON.stringify(tree).length <= 92000) return tree;
  } catch {
    // A malformed or unusually deep reply remains available in full.
  }
  return Markdown({ text });
}
