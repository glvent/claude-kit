// Code panels: a reply paragraph that is nothing but one inline code span, such
// as a `! command` to run, draws as a bash code block on a shaded panel. Inline
// code inside a sentence keeps the stock look, and so do sent prompts. A long
// fenced code block in a reply folds to a few lines, a click unfolding it. A
// paragraph or list that names image files on disk gets their thumbnails under it.
import { folds } from "../components/CodeFold.tsx";
import { type ImageStyle, MarkdownPanel, shownPaths } from "./tidy/images/reply.tsx";
import type { BundleFeature } from "./feature.ts";

type Token = { type: string; raw?: string; text?: string; panel?: boolean; fold?: boolean; tokens?: Token[] };
export type PanelToken = { type: "code"; raw: string; text: string; lang: string; panel: true };

/** The code token to draw in place of a paragraph that holds one inline code span and nothing else but blank text. */
export const loneCode = (token: Token): PanelToken | undefined => {
  if (token.type !== "paragraph") return undefined;
  const parts = (token.tokens ?? []).filter((t) => !(t.type === "text" && (t.text ?? "").trim() === ""));
  const span = parts[0];
  if (parts.length !== 1 || span?.type !== "codespan" || !span.text?.trim()) return undefined;
  return { type: "code", raw: token.raw ?? "", text: span.text, lang: "bash", panel: true };
};

/** A long fenced code block, marked to draw as a folding panel. Short blocks, and blocks already marked, stay as they are. */
export const foldable = (token: Token): Token | undefined =>
  token.type === "code" && token.panel !== true && typeof token.text === "string" && folds(token.text) ? { ...token, panel: true, fold: true } : undefined;

/** `fold` and `images` are on by default; with `fold` off only the lone inline code span draws as a panel. `images` is `thumbs` (or `true`) for thumbnails under a reply's image paths, `chips` for clickable file names, and `false` for nothing. */
export const codePanel = (options: { fold?: boolean; images?: boolean | ImageStyle } = {}): BundleFeature => {
  const fold = options.fold ?? true;
  const images = options.images ?? true;
  const imageStyle: ImageStyle = images === "chips" ? "chips" : "thumbs";
  return {
    name: "codePanel",
    host: ["jsx", "jsxs", "Box", "Text", "useTerminalSize"],
    value: {
      "markdown.token": (stock, ctx) => {
        if ((ctx as { promptMode: boolean }).promptMode) return stock;
        const token = stock as Token;
        const next = loneCode(token) ?? (fold ? foldable(token) : undefined) ?? token;
        const paths = images ? shownPaths(token) : [];
        return paths.length > 0 ? { ...next, panel: true, images: paths, ...(imageStyle === "chips" && { imageStyle }) } : next;
      },
    },
    fill: { "markdown.panel": MarkdownPanel },
  };
};
