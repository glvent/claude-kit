import { render } from "ink-testing-library";
import { act } from "react";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Text } from "@host";
import { createStore, fake, hover, lastTree, recorded, resetHost } from "../../../host/testing.tsx";
import { color } from "../../../tokens/color.ts";
import type { RenderInput } from "../../feature.ts";
import { UserRow, resetPrompts } from "../prompts.tsx";
import type { UserMessageProps } from "../props.ts";
import { setStoreFile } from "../store.ts";
import { resetFiles, setTmpRoots } from "./files.ts";
import { RETRIES, RETRY_MS } from "./Thumbs.tsx";
import { AboveThumbs, draftThumbRows, tidyImages } from "./index.tsx";

// 1920x1080 PNG header: signature, IHDR length and type, width, height.
const PNG_HEAD = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAB4AAAAQ4", "base64");

let tmp = "";
const project = (cwd: string) => cwd.replace(/[^a-zA-Z0-9]/g, "-");
// The engine's layout: <tmp>/claude-<uid>/<project>/<session>/images/<n>.png.
const paste = (projectDir: string, n: number) => {
  const dir = path.join(tmp, "claude-501", projectDir, fake.id, "images");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${n}.png`), PNG_HEAD);
};

const mounted: { unmount: () => void }[] = [];
afterEach(() => mounted.splice(0).forEach((r) => r.unmount()));
const keep = <T extends { unmount: () => void }>(r: T): T => {
  mounted.push(r);
  return r;
};

const savedTerm = process.env.TERM_PROGRAM;
beforeEach(() => {
  resetHost();
  resetFiles();
  resetPrompts();
  tmp = mkdtempSync(path.join(tmpdir(), "tidy-images-"));
  setTmpRoots([tmp]);
  setStoreFile(path.join(tmp, "store.json"));
  process.env.TERM_PROGRAM = "ghostty";
});
afterEach(() => {
  setTmpRoots(null);
  if (savedTerm === undefined) delete process.env.TERM_PROGRAM;
  else process.env.TERM_PROGRAM = savedTerm;
});

const images = () => recorded.filter((r) => r.type === "Image");

const row = (text: string, kind = "composer"): RenderInput<UserMessageProps> => ({
  surface: "terminal",
  component: "UserMessage",
  requestId: "prompt-1",
  viewport: { columns: 80, rows: 40, isFullscreen: true },
  props: { text, origin: { kind }, isExpanded: false },
});
const drawRow = (text: string, kind?: string) => {
  const i = row(text, kind);
  return keep(render(<UserRow input={i} props={i.props} stock={() => <Text>stock</Text>} />));
};

const long = ["[Image #1] look", ...Array.from({ length: 12 }, (_, i) => `line ${i + 1}`)].join("\n");

describe("tidyImages", () => {
  it("fills prompt.above and lists the host bindings it uses", () => {
    const f = tidyImages();
    expect(f.name).toBe("tidyImages");
    expect(f.fill).toHaveProperty(["prompt.above"]);
    expect(f.host).toEqual(expect.arrayContaining(["useStore", "useTerminalSize", "sessionId"]));
    // Image binds late, so the feature must not wait on it.
    expect(f.host).not.toContain("Image");
  });
});

describe("a sent prompt", () => {
  for (const [name, text] of [
    ["short", "[Image #1] look at this"],
    ["long, folded", long],
  ] as const) {
    it(`a ${name} prompt shows its thumbnail`, () => {
      paste(project(process.cwd()), 1);
      drawRow(text);
      expect(images()).toHaveLength(1);
      expect(images()[0]?.text).toBe("[Image #1]");
      expect(images()[0]?.props).toMatchObject({ source: { format: "png" }, plugin: "tidy" });
    });
  }

  it("shows images pasted under the old and new project folders after a cd", () => {
    paste("-old-project", 1);
    paste(project(process.cwd()), 2);
    drawRow("[Image #1] [Image #2] look");
    expect(images()).toHaveLength(2);
  });

  it("draws no thumbnail for a missing file, another origin or a terminal without pixels", () => {
    drawRow("[Image #1] nothing on disk");
    paste(project(process.cwd()), 1);
    resetFiles();
    drawRow("[Image #1] bridge", "bridge");
    expect(images()).toHaveLength(0);
    process.env.TERM_PROGRAM = "vscode";
    drawRow("[Image #1] vscode");
    expect(images()).toHaveLength(0);
  });
});

describe("the prompt bar", () => {
  const above = (value: string) => {
    const { store, setState } = createStore({ value });
    const r = keep(render(<AboveThumbs draft={store} stock={() => <Text>bar</Text>} />));
    return { r, setState };
  };

  it("shows thumbnails of the draft's images above the stock row, live as it changes", async () => {
    paste(project(process.cwd()), 1);
    const { r, setState } = above("hello");
    expect(images()).toHaveLength(0);
    expect(r.lastFrame()).toContain("bar");

    await act(async () => setState({ value: "see [Image #1]" }));
    expect(lastTree().filter((x) => x.type === "Image")).toHaveLength(1);
    expect(r.lastFrame()).toContain("[Image #1]");
    expect(r.lastFrame()).toContain("bar");
  });

  it("shows an image the engine writes after the draft names it", async () => {
    vi.useFakeTimers();
    try {
      const r = above("[Image #1]").r;
      expect(images()).toHaveLength(0);
      paste(project(process.cwd()), 1);
      await act(async () => vi.advanceTimersByTime(RETRY_MS));
      expect(lastTree().filter((x) => x.type === "Image")).toHaveLength(1);
      expect(r.lastFrame()).toContain("[Image #1]");
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops looking for an image that never appears", async () => {
    vi.useFakeTimers();
    try {
      above("[Image #1]");
      // Each lookup schedules the next once React has rendered, so step one at a time.
      for (let i = 0; i < RETRIES + 5; i++) await act(async () => vi.advanceTimersByTime(RETRY_MS));
      expect(vi.getTimerCount()).toBe(0);
      expect(images()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sizes thumbnails to the terminal", () => {
    paste(project(process.cwd()), 1);
    fake.rows = 12;
    above("[Image #1]");
    expect(images()[0]?.props).toMatchObject({ rows: 4 });
  });

  it("lights a thumbnail's border under the pointer", async () => {
    paste(project(process.cwd()), 1);
    above("[Image #1]");
    const border = () => lastTree().filter((x) => x.type === "Box" && x.props.borderStyle === "round").at(-1)?.props;
    expect(border()).toMatchObject({ borderColor: color.thumbBorder, borderDimColor: true });
    await act(async () => hover(0));
    expect(border()).toMatchObject({ borderColor: color.thumbBorderHover, borderDimColor: false });
  });
});

describe("draftThumbRows", () => {
  it("leaves the prompt bar the rows its draft wraps to", () => {
    const four = "word ".repeat(40);
    expect(draftThumbRows("hi", 60, 40)).toBe(8);
    expect(draftThumbRows(four, 60, 17)).toBe(17 - 5 - 2 - 4);
  });
  it("draws no thumbnail when under two rows are left", () => {
    expect(draftThumbRows("word ".repeat(40), 60, 12)).toBe(0);
  });
});
