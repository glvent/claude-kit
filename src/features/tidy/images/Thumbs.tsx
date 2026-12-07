// Thumbnails of the images a prompt refers to as `[Image #N]`: above a sent
// prompt, and above the prompt bar for the draft.
import { useEffect, useMemo, useState } from "react";
import { Box, Image, cellPixels } from "@host";
import { color } from "../../../tokens/color.ts";
import { claim } from "../click.ts";
import { type Pic, hidden, pics } from "./files.ts";
import { showImage, useShownImage } from "./Viewer.tsx";

const IMAGE_REF = /\[Image #(\d+)\]/g;
const MAX_PER_ROW = 6;
// The draft shows `[Image #N]` before the engine has written N.png, so a miss is looked up again for a while.
export const RETRY_MS = 200;
export const RETRIES = 25;

/** The distinct image numbers a prompt refers to, in order, at most one row's worth. */
export const imageNumbers = (text: string): number[] => {
  const seen = new Set<number>();
  for (const m of text.matchAll(IMAGE_REF)) seen.add(Number(m[1]));
  return [...seen].slice(0, MAX_PER_ROW);
};

/** One bordered thumbnail; the pointer lights the border, and a click opens it in the viewer. */
export function Thumb({ pic, scope }: { pic: Pic; scope: string }) {
  const [isHover, setHover] = useState(false);
  // While the viewer is open, the thumbnail keeps its place but draws no pixels,
  // since the terminal would draw them over the viewer's backdrop.
  const isCovered = useShownImage() !== null;
  return (
    <Box
      borderStyle="round"
      borderColor={isHover ? color.thumbBorderHover : color.thumbBorder}
      borderDimColor={!isHover}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={claim(() => showImage(pic))}
    >
      {isCovered ? (
        <Box width={pic.columns} height={pic.rows} />
      ) : (
        <Image plugin="tidy" elementKey={`${scope}-img`} source={{ file: pic.path, format: pic.format }} columns={pic.columns} rows={pic.rows} alt={`[${pic.label}]`} />
      )}
    </Box>
  );
}

export type ThumbsProps = {
  /** The prompt's text. */
  text: string;
  /** The cells the row may take. */
  width: number;
  /** The most rows a thumbnail may take. */
  maxRows: number;
  /** `sent` above a sent prompt, `draft` above the prompt bar. */
  variant: "sent" | "draft";
};

/** The thumbnails for `text`, or nothing: no images, none found, or a terminal that draws no pixels. */
export function Thumbs({ text, width, maxRows, variant }: ThumbsProps) {
  const nums = imageNumbers(text);
  const key = nums.join();
  const isSent = variant === "sent";
  // Lookups made for `key`; a new `key` starts again from 0.
  const [tries, setTries] = useState({ key, n: 0 });
  const tried = tries.key === key ? tries.n : 0;
  const found = useMemo(() => {
    if (nums.length === 0 || hidden()) return [];
    const each = isSent ? Math.floor((width - 4 - (nums.length - 1)) / nums.length) : Math.floor((width - 2 * nums.length) / nums.length);
    const px = cellPixels();
    return pics(nums, { maxColumns: Math.max(1, Math.min(32, each) - 2), maxRows, cellAspect: px && px.height / px.width });
    // `nums` is derived from `key`; `tried` forces a fresh lookup.
  }, [key, width, maxRows, isSent, tried]);
  const missing = found.length < nums.length && !hidden();
  useEffect(() => {
    if (!missing || tried >= RETRIES) return;
    const t = setTimeout(() => setTries({ key, n: tried + 1 }), RETRY_MS);
    return () => clearTimeout(t);
  }, [missing, key, tried]);
  if (found.length === 0) return null;

  const scope = isSent ? "img" : "draft-img";
  const thumbs = found.map((p) => <Thumb key={p.n} pic={p} scope={`${scope}-${p.n}`} />);
  return isSent ? (
    <Box flexDirection="row" flexWrap="wrap" columnGap={1} paddingLeft={2} marginTop={1}>
      {thumbs}
    </Box>
  ) : (
    <Box flexDirection="row" columnGap={2}>
      {thumbs}
    </Box>
  );
}
