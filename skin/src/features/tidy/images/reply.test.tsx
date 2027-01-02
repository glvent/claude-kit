import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { render } from "ink-testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { recorded, resetHost } from "../../../host/testing.tsx";
import { codePanel } from "../../reply/markdown.ts";
import { resetFiles } from "./files.ts";
import { imageSize } from "./png.ts";
import { MarkdownPanel, imagePaths } from "./reply.tsx";

// 1920x1080 PNG header: signature, IHDR length and type, width, height.
const PNG_HEAD = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAB4AAAAQ4", "base64");

describe("imagePaths", () => {
  it("finds absolute and home paths to image files, once each", () => {
    expect(imagePaths("Screenshot: \n/private/tmp/s/patched.png and ~/a b/x.JPG")).toEqual(["/private/tmp/s/patched.png"]);
    expect(imagePaths("`/a/b.webp`, [shot](/c/d.gif) and /a/b.webp")).toEqual(["/a/b.webp", "/c/d.gif"]);
    expect(imagePaths("~/shots/one.jpeg")).toEqual(["~/shots/one.jpeg"]);
  });

  it("skips relative paths, URLs and other files", () => {
    expect(imagePaths("scratch/x.png https://example.com/x.png /a/b.pngx /a/notes.md")).toEqual([]);
  });
});

describe("imageSize", () => {
  it("reads GIF, WebP and JPEG sizes", () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]);
    expect(imageSize(gif)).toEqual({ w: 320, h: 240, format: "gif" });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03]);
    expect(imageSize(jpeg)).toEqual({ w: 800, h: 600, format: "jpeg" });
    const webp = new Uint8Array(30);
    webp.set([...Buffer.from("RIFF")], 0);
    webp.set([...Buffer.from("WEBPVP8X")], 8);
    webp.set([0x7f, 0x02, 0x00, 0xdf, 0x01, 0x00], 24);
    expect(imageSize(webp)).toEqual({ w: 640, h: 480, format: "webp" });
    expect(imageSize(new Uint8Array(30))).toBeNull();
  });
});

describe("reply thumbnails", () => {
  let dir = "";
  const savedTerm = process.env.TERM_PROGRAM;
  const token = codePanel().value!["markdown.token"]!;
  beforeEach(() => {
    resetHost();
    resetFiles();
    dir = mkdtempSync(path.join(tmpdir(), "reply-images-"));
    process.env.TERM_PROGRAM = "ghostty";
  });
  afterEach(() => {
    if (savedTerm === undefined) delete process.env.TERM_PROGRAM;
    else process.env.TERM_PROGRAM = savedTerm;
  });

  const para = (raw: string) => ({ type: "paragraph", raw, tokens: [{ type: "text", raw, text: raw }] });

  it("marks a reply paragraph that names an image on disk", () => {
    const file = path.join(dir, "shot.png");
    writeFileSync(file, PNG_HEAD);
    const p = para(`Screenshot:\n${file} and ${dir}/missing.png`);
    expect(token(p, { promptMode: false })).toEqual({ ...p, panel: true, images: [file] });
    expect(token(p, { promptMode: true })).toBe(p);
    process.env.TERM_PROGRAM = "vscode";
    expect(token(p, { promptMode: false })).toBe(p);
  });

  it("leaves a paragraph without image files alone", () => {
    const p = para(`See ${dir}/missing.png`);
    expect(token(p, { promptMode: false })).toBe(p);
  });

  it("draws the stock text, then a thumbnail of the file", () => {
    const file = path.join(dir, "shot.png");
    writeFileSync(file, PNG_HEAD);
    const r = render(<MarkdownPanel token={{ type: "paragraph", images: [file] }} stock={() => <Text>words</Text>} />);
    expect(r.lastFrame()).toContain("words");
    const image = recorded.find((x) => x.type === "Image");
    expect(image?.props).toMatchObject({ source: { file, format: "png" } });
    expect(image?.text).toBe("[shot.png]");
    r.unmount();
  });

  it("with images set to chips, marks the token and draws file names instead of thumbnails", () => {
    const file = path.join(dir, "shot.png");
    writeFileSync(file, PNG_HEAD);
    const p = para(`Screenshot:\n${file}`);
    const chips = codePanel({ images: "chips" }).value!["markdown.token"]!;
    expect(chips(p, { promptMode: false })).toEqual({ ...p, panel: true, images: [file], imageStyle: "chips" });
    const r = render(<MarkdownPanel token={{ type: "paragraph", images: [file], imageStyle: "chips" }} stock={() => <Text>words</Text>} />);
    expect(r.lastFrame()).toContain("words");
    expect(r.lastFrame()).toContain("[shot.png]");
    expect(recorded.find((x) => x.type === "Image")).toBeUndefined();
    r.unmount();
  });
});
