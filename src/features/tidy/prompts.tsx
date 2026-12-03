// A sent prompt drawn as the engine draws it, folded to a few lines when it is
// long: a click on its text folds or unfolds it, and `/fold-prompts` sets every
// row at once. Thumbnails of the images it refers to sit above it.
import type { ReactNode } from "react";
import { useState } from "react";
import { Box, Text } from "@host";
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature, RenderProps } from "../feature.ts";
import { claim } from "./click.ts";
import { cut, moreLines, unwrap } from "./fold.ts";
import { Thumbs, imageNumbers } from "./images/Thumbs.tsx";
import type { UserMessageProps } from "./props.ts";
import { cell, family } from "./state.ts";
import { storeGet, storeSet } from "./store.ts";
import { NoticeRow, isNotice } from "./tools/notice.tsx";

const STORE_KEY = "isFoldedByDefault";
// The cells around a prompt's text: `> ` before it, one of padding after.
const PREFIX = 3;

/** A row's own choice, good until `/fold-prompts` bumps the epoch. */
type Override = { epoch: number; isFolded: boolean };

const isFoldedByDefault = cell(true);
// Bumped by `/fold-prompts all|none`, so every row drops its own choice.
const epoch = cell(0);
const override = family<Override | null>(null);

let isLoaded = false;
// The saved default, read once before the first row draws.
const load = (): void => {
  if (isLoaded) return;
  isLoaded = true;
  const stored = storeGet(STORE_KEY);
  if (typeof stored === "boolean") isFoldedByDefault.set(() => stored);
};

/** Forgets every fold choice and the default, so the next row reads the store again. Tests use it. */
export const resetPrompts = (): void => {
  isLoaded = false;
  isFoldedByDefault.reset();
  epoch.reset();
  override.reset();
};

// The user's own prompts: typed here or sent from a phone.
const isOwn = (kind: string) => kind === "composer" || kind === "bridge";

type Props = RenderProps<UserMessageProps>;

/** The prompt row as the engine draws it: a blank line of its background above and below the text. */
function Row({ hover, children }: { hover?: { isHover: boolean; set: (v: boolean) => void }; children: ReactNode }) {
  return (
    <Box
      marginTop={1}
      paddingY={1}
      paddingRight={1}
      backgroundColor={hover?.isHover ? color.promptBackgroundHover : color.promptBackground}
      {...(hover && { onMouseEnter: () => hover.set(true), onMouseLeave: () => hover.set(false) })}
    >
      <Text color={color.foldDim}>{glyph.prompt} </Text>
      {children}
    </Box>
  );
}

function PromptRow({ input, props, stock }: Props) {
  load();
  const defaultFolded = isFoldedByDefault.use();
  const current = epoch.use();
  const own = override.use(input.requestId);
  const [isHover, setHover] = useState(false);

  const text = unwrap(props.text);
  const drawStock = () => (text === props.text ? stock() : stock({ ...input, props: { ...props, text } }));
  const isTerminal = input.surface === "terminal";
  const withThumbs = (row: ReactNode): ReactNode =>
    isTerminal && props.origin.kind === "composer" && imageNumbers(props.text).length > 0 ? (
      <Box flexDirection="column">
        <Thumbs text={props.text} width={input.viewport?.columns ?? 80} maxRows={8} variant="sent" />
        {row}
      </Box>
    ) : (
      row
    );

  // ctrl+o and exports draw every prompt whole. Other surfaces, such as the
  // desktop app, draw the engine's row unfolded.
  if (!isTerminal || props.isExpanded || !isOwn(props.origin.kind)) return withThumbs(drawStock());

  const folded = cut(text, (input.viewport?.columns ?? 80) - PREFIX);

  // A short prompt has nothing to fold, so it takes no clicks or hint.
  if (folded.hidden === 0) {
    return withThumbs(
      <Row>
        <Box flexGrow={1} flexShrink={1}>
          <Text>{text}</Text>
        </Box>
      </Row>,
    );
  }

  const isFolded = own?.epoch === current ? own.isFolded : defaultFolded;
  const toggle = () => override.set(input.requestId, () => ({ epoch: current, isFolded: !isFolded }));

  // A long prompt's background lightens under the pointer. A click on the text
  // toggles it; the hint on the bottom padding line, shown only under the
  // pointer, is text alone, so it takes no line of its own and no press.
  return withThumbs(
    <Row hover={{ isHover, set: setHover }}>
      <Box flexGrow={1} flexShrink={1} onClick={claim(toggle)}>
        <Text>{isFolded ? folded.text : text}</Text>
      </Box>
      {isHover && (
        <Box position="absolute" bottom={0} right={1} backgroundColor={color.promptBackgroundHover}>
          <Text>
            <Text color={color.foldDim}> {isFolded ? glyph.promptFolded : glyph.promptOpen} </Text>
            <Text color={color.foldHint}>{isFolded ? moreLines(folded.hidden) : "fold"} </Text>
          </Text>
        </Box>
      )}
    </Row>,
  );
}

/** A sent prompt, or a task notification drawn as a tool row. */
export function UserRow(p: Props): ReactNode {
  if (isNotice(p.input)) return <NoticeRow {...p} />;
  return <PromptRow {...p} />;
}

const REPLY = { folded: "Long prompts are folded.", open: "Long prompts are unfolded." };

/** `/fold-prompts [all|none]`: sets the default for every long prompt, and the saved one. */
export const foldPromptsCommand = {
  type: "local",
  name: "fold-prompts",
  description: "Fold or unfold every long sent prompt: toggle, all, or none",
  argumentHint: "[all|none]",
  supportsNonInteractive: true,
  load: () =>
    Promise.resolve({
      call: (args: string) => {
        load();
        const arg = args.trim().toLowerCase();
        const isFolded = arg === "all" ? true : arg === "none" ? false : !isFoldedByDefault.get();
        isFoldedByDefault.set(() => isFolded);
        epoch.set((n) => n + 1);
        storeSet(STORE_KEY, isFolded);
        return { type: "text", value: isFolded ? REPLY.folded : REPLY.open };
      },
    }),
};

/** Long sent prompts folded to a few lines, with thumbnails of their images. */
export const tidyPrompts = (): BundleFeature => ({
  name: "tidyPrompts",
  host: ["jsx", "jsxs", "Box", "Text", "sessionId"],
  fill: { "render.UserMessage": UserRow },
  value: { "command.list": (stock) => [...(stock as unknown[]), foldPromptsCommand] },
});
