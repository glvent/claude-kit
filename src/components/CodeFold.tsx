// A long fenced code block in a reply, folded to a few lines: a click on it
// folds or unfolds it, and the hint at its bottom-right shows under the pointer.
import type { ReactNode } from "react";
import { useState } from "react";
import { Box, Text } from "@host";
import { claim } from "../features/tidy/click.ts";
import { cut, moreLines } from "../features/tidy/fold.ts";
import { family } from "../features/tidy/state.ts";
import { color } from "../tokens/color.ts";
import { glyph } from "../tokens/glyph.ts";
import { CodePanel } from "./CodePanel.tsx";

/** A fenced code token as the markdown lexer builds it. */
export type CodeToken = { type: "code"; raw?: string; text: string; lang?: string };

// The cells around a reply's text: the bullet's 2 before it, one of padding after.
const BULLET = 2;
const PAD = 1;

/** The cells a folded block's lines may take. */
export const foldWidth = (): number => (process.stdout.columns || 80) - BULLET - PAD;

// Whether each block is open, keyed by its source. Blocks start folded.
const isOpen = family(false);

/** Forgets every choice, so each block starts folded again. Tests use it. */
export const resetCodeFold = (): void => isOpen.reset();

/** Whether `text` is long enough to fold at the terminal's width. */
export const folds = (text: string): boolean => cut(text, foldWidth()).hidden > 0;

type Props = { token: CodeToken; stock: (token?: CodeToken) => ReactNode };

export function CodeFold({ token, stock }: Props) {
  const key = token.raw ?? token.text;
  const open = isOpen.use(key);
  const [isHover, setHover] = useState(false);
  const folded = cut(token.text, foldWidth());

  // A block that fits has nothing to fold, so it takes no clicks or hint.
  if (folded.hidden === 0) return <>{stock()}</>;

  const background = isHover ? color.promptBackgroundHover : undefined;
  return (
    <Box
      paddingRight={PAD}
      backgroundColor={background}
      onClick={claim(() => isOpen.set(key, (v) => !v))}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <Box flexGrow={1} flexShrink={1}>
        {open ? stock() : stock({ ...token, text: folded.text })}
      </Box>
      {isHover && (
        <Box position="absolute" bottom={0} right={PAD} backgroundColor={color.promptBackgroundHover}>
          <Text>
            <Text color={color.foldDim}> {open ? glyph.codeOpen : glyph.codeFolded} </Text>
            <Text color={color.foldHint}>{open ? "fold" : moreLines(folded.hidden)} </Text>
          </Text>
        </Box>
      )}
    </Box>
  );
}

/** The `markdown.panel` fill: a marked long block folds, any other panel is a plain code panel. */
export function CodeBlock({ token, stock }: Props & { token: { fold?: boolean } }) {
  return token.fold ? <CodeFold token={token} stock={stock} /> : <CodePanel stock={stock} />;
}
