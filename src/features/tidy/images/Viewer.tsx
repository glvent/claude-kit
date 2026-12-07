// A clicked thumbnail, shown in a dialog centered over a darkened, blurred
// screen. The screen behind darkens toward the scrim (the `screen.dim` slot)
// and stays faintly readable. A terminal cannot blur its own text, so the slot
// also hands over the frame as it stood when the viewer opened, and where the
// terminal draws images, a blurred picture of it covers the screen behind the
// dialog. The dialog has no card of its own: its fill is the scrim itself, so
// only its title, size and image stand out, and the dim leaves its cells as
// they are.
import { useSyncExternalStore } from "react";
import { Box, Image, Text, cellPixels, hasHost, usePreInput, useTerminalSize } from "@host";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import { claim } from "../click.ts";
import type { Pic } from "./files.ts";
import { fitImage } from "./png.ts";
import { backdropOf, snapshot, type Backdrop, type Hole, type Screen, type StylePool } from "./blur.ts";
import { scrim, type Code } from "./scrim.ts";

// The open image, shared by every thumbnail and the one viewer.
let shown: Pic | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Opens `pic` in the viewer, or closes the viewer with `null`. */
export const showImage = (pic: Pic | null): void => {
  if (pic === shown) return;
  shown = pic;
  opened++;
  pending = false;
  backdrop = null;
  listeners.forEach((l) => l());
};

/** The image the viewer shows, or null while it is closed. */
export const useShownImage = (): Pic | null => useSyncExternalStore(subscribe, () => shown);

// The dialog's engine node, whose cells the dim leaves bright. One callback
// for every render, so React does not detach and reattach it each time.
let dialog: unknown = null;
const holdDialog = (node: unknown) => {
  dialog = node;
};

// The blurred picture of the screen behind the dialog, for a screen of its
// size; whether one is being drawn; and which opening of the viewer it is for,
// so a picture drawn for an image already closed is dropped.
type Behind = { cols: number; rows: number; source: Backdrop };
let backdrop: Behind | null = null;
let pending = false;
let opened = 0;

/** The blurred screen behind the open image, or null until it is drawn. */
export const useBackdrop = (): Behind | null => useSyncExternalStore(subscribe, () => backdrop);

/** The cells the dialog covers, rounded outward as the dim rounds them. */
const holeOf = (node: unknown): Hole | null => {
  const l = (node as { cachedLayout?: { x: number; y: number; width: number; height: number } } | null)?.cachedLayout;
  if (!l) return null;
  return { x0: Math.floor(l.x), y0: Math.floor(l.y), x1: Math.ceil(l.x + l.width), y1: Math.ceil(l.y + l.height) };
};

/** Takes the frame, before it darkens, and draws it blurred once the paint is done. Only the first frame of an opening, or of a new screen size. */
const snap = (screen: Screen, pool: StylePool): void => {
  if (shown === null || pending || (backdrop && backdrop.cols === screen.width && backdrop.rows === screen.height)) return;
  const frame = snapshot(screen, pool, holeOf(dialog));
  const px = cellPixels();
  const aspect = px && px.width > 0 ? px.height / px.width : 2;
  const at = opened;
  pending = true;
  setTimeout(() => {
    if (at !== opened) return;
    let source: Backdrop;
    try {
      source = backdropOf(frame, aspect);
    } catch {
      // Left pending, so a frame that cannot be drawn is not tried again until the viewer opens anew.
      return;
    }
    pending = false;
    backdrop = { cols: frame.cols, rows: frame.rows, source };
    listeners.forEach((l) => l());
  }, 0);
};

/** How the screen darkens, the box that keeps its look, and the frame before it darkens. One value, so the slot's cache of dimmed styles holds while the viewer stays open. */
export const dimmed: ((codes: Code[]) => Code[]) & { keep: () => unknown; snap: typeof snap } = Object.assign((codes: Code[]) => scrim(codes), { keep: () => dialog, snap });

/** The `screen.dim` value: the screen darkens while an image is open. */
export const dimWhileShown = (): false | typeof dimmed => shown !== null && dimmed;

// The share of the screen the dialog may take, and the rows in it besides the
// image: the title, the size and the gap above the image.
const SHARE = 0.8;
const TEXT_ROWS = 3;

/** Closes on Escape. Without the host's key hook, a click still closes. */
function EscapeCloses({ isOpen }: { isOpen: boolean }) {
  usePreInput(
    (_input, key) => {
      if (!key.escape) return false;
      showImage(null);
      return true;
    },
    { isActive: isOpen },
  );
  return null;
}

/** The `overlay` fill: the open image over the whole screen, or nothing. */
export function Viewer() {
  const pic = useShownImage();
  const behind = useBackdrop();
  const { columns, rows } = useTerminalSize();
  const keys = hasHost("usePreInput") ? <EscapeCloses isOpen={pic !== null} /> : null;
  if (!pic) return keys;
  const px = cellPixels();
  const size = fitImage(pic.w, pic.h, {
    maxColumns: Math.max(1, Math.floor(columns * SHARE)),
    maxRows: Math.max(1, Math.floor(rows * SHARE) - TEXT_ROWS),
    cellAspect: px && px.height / px.width,
  });
  const close = claim(() => showImage(null));
  return (
    <>
      {keys}
      {/* The blurred screen, under everything else; on a screen of another size it waits for the next frame's picture. Where the terminal draws no images it shows nothing, and the darkened screen stays. */}
      {behind && behind.cols === columns && behind.rows === rows ? (
        <Box position="absolute" top={0} left={0}>
          <Image plugin="tidy" elementKey="viewer-backdrop" source={behind.source} columns={columns} rows={rows} alt="" />
        </Box>
      ) : null}
      <Box position="absolute" top={0} left={0} width={columns} height={rows} alignItems="center" justifyContent="center" onClick={close}>
        {/* The dialog: its scrim fill hides the text under it and matches the darkened screen, a text selection skips it, and a click inside it stays open. */}
        <Box ref={holdDialog} noSelect backgroundColor={color.viewerScrim} flexDirection="column" onClick={claim(() => {})}>
          <Box justifyContent="space-between">
            <Text bold color={color.viewerTitle}>{`Image #${pic.n}`}</Text>
            <Box onClick={close}>
              <Text color={color.viewerClose}>{glyph.viewerClose}</Text>
            </Box>
          </Box>
          <Text color={color.viewerHint}>{`${pic.w} x ${pic.h}`}</Text>
          <Box marginTop={1}>
            <Image plugin="tidy" elementKey="viewer-img" source={{ file: pic.path, format: "png" }} columns={size.columns} rows={size.rows} alt={`[Image #${pic.n}]`} />
          </Box>
        </Box>
      </Box>
    </>
  );
}
