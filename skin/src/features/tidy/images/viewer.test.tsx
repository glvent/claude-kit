import { render } from "ink-testing-library";
import { act } from "react";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Box, Text } from "@host";
import { click, createStore, fake, lastTree, press, resetHost } from "../../../host/testing.tsx";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import { resetFiles, setTmpRoots } from "./files.ts";
import { Viewer, dimWhileShown, dimmed, showImage } from "./Viewer.tsx";
import { scrim } from "./scrim.ts";
import { AboveThumbs, tidyImages } from "./index.tsx";

// 1920x1080 PNG header: signature, IHDR length and type, width, height.
const PNG_HEAD = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAB4AAAAQ4", "base64");

let tmp = "";
const savedTerm = process.env.TERM_PROGRAM;
const mounted: { unmount: () => void }[] = [];

beforeEach(() => {
  resetHost();
  resetFiles();
  tmp = mkdtempSync(path.join(tmpdir(), "tidy-viewer-"));
  setTmpRoots([tmp]);
  process.env.TERM_PROGRAM = "ghostty";
  const dir = path.join(tmp, "claude-501", process.cwd().replace(/[^a-zA-Z0-9]/g, "-"), fake.id, "images");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "1.png"), PNG_HEAD);
});
afterEach(() => {
  act(() => showImage(null));
  mounted.splice(0).forEach((r) => r.unmount());
  setTmpRoots(null);
  if (savedTerm === undefined) delete process.env.TERM_PROGRAM;
  else process.env.TERM_PROGRAM = savedTerm;
});

// The prompt bar with one thumbnail, and the overlay the root container draws last.
// A state change re-renders only its subscribers, so `redraw` renders the whole
// tree again: `lastTree` then holds every element on screen.
let redraw = () => {};
const screen = () => {
  const { store } = createStore({ value: "see [Image #1]" });
  // One root Box, so one render pass records both the prompt bar and the overlay.
  const tree = () => (
    <Box>
      <AboveThumbs draft={store} stock={() => <Text>bar</Text>} />
      <Viewer />
    </Box>
  );
  const r = render(tree());
  mounted.push(r);
  redraw = () => act(() => r.rerender(tree()));
  return r;
};
type Shown = { elementKey?: string; columns?: number; rows?: number };
const images = () => lastTree().filter((x) => x.type === "Image").map((x) => x.props as unknown as Shown);
// The image's dialog; the full-screen box around it is its parent.
const isDialog = (x: ReturnType<typeof lastTree>[number]) => x.type === "Box" && x.props.backgroundColor === color.viewerScrim;
const dialog = () => lastTree().find(isDialog);
const backdrop = () => {
  const tree = lastTree();
  const at = tree.findIndex(isDialog);
  return at < 0 ? undefined : tree.slice(0, at).findLast((x) => x.type === "Box" && x.depth === (tree[at]?.depth ?? 0) - 1);
};
const texts = () => lastTree().flatMap((x) => (x.text === undefined ? [] : [x.text]));

describe("the image viewer", () => {
  it("fills the overlay slot and dims the screen while open", () => {
    expect(tidyImages().fill).toHaveProperty("overlay", Viewer);
    expect(tidyImages().value).toHaveProperty("screen.dim", dimWhileShown);
  });

  it("darkens each style with the scrim", () => {
    const codes = [{ type: "ansi", code: "\x1b[38;2;200;200;200m", endCode: "\x1b[39m" }];
    expect(dimmed(codes)).toEqual(scrim(codes));
  });

  it("draws nothing until a thumbnail is clicked", () => {
    screen();
    expect(backdrop()).toBeUndefined();
    expect(images().map((x) => x.elementKey)).toEqual(["draft-img-1-img"]);
  });

  it("opens a clicked thumbnail large over the dimmed, still visible screen", async () => {
    screen();
    expect(dimWhileShown()).toBe(false);
    await act(async () => click(0));
    redraw();
    expect(dimWhileShown()).toBe(dimmed);
    expect(backdrop()?.props).toMatchObject({ position: "absolute", top: 0, left: 0, width: fake.columns, height: fake.rows });
    // The screen shows through around the dialog, whose cells alone keep their look.
    expect(backdrop()?.props).not.toHaveProperty("backgroundColor");
    expect(backdrop()?.props).not.toHaveProperty("opaque");
    expect(dialog()?.props).toMatchObject({ noSelect: true });
    expect(dimmed.keep()).toBeTruthy();
    // Only the large image draws pixels: the thumbnail would show through the backdrop.
    const shown = images();
    expect(shown.map((x) => x.elementKey)).toEqual(["viewer-img"]);
    expect(Number(shown[0]?.columns)).toBeGreaterThan(32);
    expect(Number(shown[0]?.columns)).toBeLessThanOrEqual(Math.floor(fake.columns * 0.8));
    expect(Number(shown[0]?.rows)).toBeLessThanOrEqual(Math.floor(fake.rows * 0.8) - 3);
    // No card: no border or padding, only a title, the close mark and the image's size.
    for (const prop of ["borderStyle", "paddingX", "paddingY", "padding"]) expect(dialog()?.props).not.toHaveProperty(prop);
    expect(texts()).toEqual(expect.arrayContaining(["Image #1", glyph.viewerClose, "1920 x 1080"]));
  });

  it("puts a blurred picture of the frame under the dialog, once drawn", async () => {
    screen();
    await act(async () => click(0));
    redraw();
    // A blank frame of the terminal's size, its only style the default one.
    const frame = { width: fake.columns, height: fake.rows, cells: new Int32Array(fake.columns * fake.rows * 2), charPool: { get: () => " " } };
    const pool = { get: () => [] };
    dimmed.snap(frame, pool);
    // The picture is drawn after the paint, and later frames take no new one.
    expect(images().map((x) => x.elementKey)).toEqual(["viewer-img"]);
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    redraw();
    expect(images().map((x) => x.elementKey)).toEqual(["viewer-backdrop", "viewer-img"]);
    const [behind] = lastTree().filter((x) => x.type === "Image");
    expect(behind?.props).toMatchObject({ columns: fake.columns, rows: fake.rows });
    expect(behind?.text).toBe("");
    expect((behind?.props as { source?: unknown } | undefined)?.source).toHaveProperty("rgba");
    act(() => showImage(null));
    redraw();
    expect(images().map((x) => x.elementKey)).toEqual(["draft-img-1-img"]);
  });

  it("drops a picture drawn for a viewer already closed, or for another screen size", async () => {
    screen();
    await act(async () => click(0));
    const frame = (width: number, height: number) => ({ width, height, cells: new Int32Array(width * height * 2), charPool: { get: () => " " } });
    dimmed.snap(frame(fake.columns, fake.rows), { get: () => [] });
    act(() => showImage(null));
    await act(async () => click(0));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    redraw();
    expect(images().map((x) => x.elementKey)).toEqual(["viewer-img"]);
    dimmed.snap(frame(fake.columns + 1, fake.rows), { get: () => [] });
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    redraw();
    expect(images().map((x) => x.elementKey)).toEqual(["viewer-img"]);
  });

  it("closes on Escape and gives the thumbnail its pixels back", async () => {
    screen();
    await act(async () => click(0));
    let consumed = false;
    await act(async () => {
      consumed = press("", { escape: true });
    });
    expect(consumed).toBe(true);
    redraw();
    expect(backdrop()).toBeUndefined();
    expect(dimWhileShown()).toBe(false);
    expect(dimmed.keep()).toBeNull();
    expect(images().map((x) => x.elementKey)).toEqual(["draft-img-1-img"]);
  });

  it("lets other keys through, and lets Escape through while closed", async () => {
    screen();
    expect(press("", { escape: true })).toBe(false);
    await act(async () => click(0));
    expect(press("a")).toBe(false);
  });

  it("closes on a click", async () => {
    screen();
    await act(async () => click(0));
    redraw();
    // The thumbnail, the backdrop, the dialog, then the close mark.
    await act(async () => click(1));
    redraw();
    expect(backdrop()).toBeUndefined();
  });

  it("stays open on a click inside the dialog and closes on the close mark", async () => {
    screen();
    await act(async () => click(0));
    redraw();
    await act(async () => click(2));
    redraw();
    expect(backdrop()).toBeDefined();
    await act(async () => click(3));
    redraw();
    expect(backdrop()).toBeUndefined();
  });
});
