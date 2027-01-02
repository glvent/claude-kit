// Previews of the image files a reply names: a paragraph or list that holds
// an absolute or `~/` path to a PNG, JPEG, GIF or WebP file on disk draws as
// usual, with a row of thumbnails, or of file-name chips, under it. A click
// opens one in the viewer.
import fs from "node:fs";
import os from "node:os";
import { type ReactNode, useState } from "react";
import { Box, Text, cellPixels, useTerminalSize } from "@host";
import { CodeBlock } from "../../../components/reply/CodeFold.tsx";
import { color } from "../../../tokens/color.ts";
import { claim } from "../click.ts";
import { type Pic, hidden, picAt } from "./files.ts";
import { Thumb } from "./Thumbs.tsx";
import { showImage } from "./Viewer.tsx";

/** How a reply's images show: `thumbs` draws a row of thumbnails, `chips` a row of file names. */
export type ImageStyle = "thumbs" | "chips";

// A path starts at `/` or `~/` after the start or a character no path holds
// before it, and runs to the image extension.
const IMAGE_PATH = /(?<![\w.~/:-])((?:~\/|\/)[^\s`'"()<>[\]*]+?\.(?:png|jpe?g|gif|webp))(?![\w/-])/gi;
const MAX_PER_ROW = 6;
const MAX_COLUMNS = 32;
const MAX_ROWS = 8;

/** The distinct image paths in `text`, in order, at most one row's worth. */
export const imagePaths = (text: string): string[] => [...new Set([...text.matchAll(IMAGE_PATH)].map((m) => m[1]!))].slice(0, MAX_PER_ROW);

const isFile = (path: string): boolean => {
  try {
    return fs.statSync(path.startsWith("~/") ? `${os.homedir()}${path.slice(1)}` : path).isFile();
  } catch {
    return false;
  }
};

/** The image files a reply's paragraph or list names that exist on disk, or none where the terminal draws no pixels. */
export const shownPaths = (token: { type: string; raw?: string }): string[] => {
  if ((token.type !== "paragraph" && token.type !== "list") || !token.raw || hidden()) return [];
  return imagePaths(token.raw).filter(isFile);
};

/** One row of thumbnails for `paths`, under the text that names them. */
export function ReplyThumbs({ paths }: { paths: string[] }): ReactNode {
  const { columns } = useTerminalSize();
  const each = Math.floor((columns - 4 - (paths.length - 1)) / paths.length);
  const px = cellPixels();
  const box = { maxColumns: Math.max(1, Math.min(MAX_COLUMNS, each) - 2), maxRows: MAX_ROWS, cellAspect: px && px.height / px.width };
  const pics = paths.map((p) => picAt(p, box)).filter((p) => p !== null);
  if (pics.length === 0) return null;
  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
      {pics.map((p) => (
        <Thumb key={p.path} pic={p} scope={`reply-${p.path}`} />
      ))}
    </Box>
  );
}

/** One file name in brackets; the pointer lights it, and a click opens the image in the viewer. */
function Chip({ pic }: { pic: Pic }): ReactNode {
  const [isHover, setHover] = useState(false);
  return (
    <Box onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onClick={claim(() => showImage(pic))}>
      <Text color={isHover ? color.thumbBorderHover : color.thumbBorder} dimColor={!isHover}>
        [{pic.label}]
      </Text>
    </Box>
  );
}

/** One row of file-name chips for `paths`, under the text that names them. */
export function ReplyChips({ paths }: { paths: string[] }): ReactNode {
  // The size only fits a thumbnail; the viewer sizes the image again.
  const pics = paths.map((p) => picAt(p, { maxColumns: 1, maxRows: 1 })).filter((p) => p !== null);
  if (pics.length === 0) return null;
  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
      {pics.map((p) => (
        <Chip key={p.path} pic={p} />
      ))}
    </Box>
  );
}

type PanelProps = { token: { type: string; images?: string[]; imageStyle?: ImageStyle; fold?: boolean }; stock: (token?: any) => ReactNode };

/** The `markdown.panel` fill: a token marked with `images` draws as stock (or as a code panel) with its thumbnails or chips under it; any other marked token is a code panel. */
export function MarkdownPanel({ token, stock }: PanelProps): ReactNode {
  const block = token.type === "code" ? <CodeBlock token={token as never} stock={stock} /> : stock();
  if (!token.images?.length) return block;
  return (
    <Box flexDirection="column">
      {block}
      {token.imageStyle === "chips" ? <ReplyChips paths={token.images} /> : <ReplyThumbs paths={token.images} />}
    </Box>
  );
}
