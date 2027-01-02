import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dimHex, flow, flowMentions, icons, shorten, type IconMap } from "./flow.ts";

// A small icon map in build.py's shape.
const map: IconMap = {
  icons: {
    file: [0xf7000, "#cbd5e1"],
    folder_gray: [0xf7001, "#94a3b8"],
    folder_src: [0xf7002, "#4ade80"],
    typescript: [0xf7003, "#3b82f6"],
    json: [0xf7004, "#facc15"],
    nodejs: [0xf7005, "#84cc16"],
    log: [0xf7006, "#a3a3a3"],
  },
  file: "file",
  folder: "folder_gray",
  fileNames: { "package.json": "nodejs" },
  fileExtensions: { ts: "typescript", json: "json", log: "log", js: "typescript" },
  folderNames: { src: "folder_src" },
};

// The legacy patch's own runtime, cut from its output, over the same map.
const { legacy } = JSON.parse(fs.readFileSync(new URL("../../patch/fixtures/slots/reply/flow.json", import.meta.url), "utf8")).slots.markdown;
const runtime = (legacy as string).slice((legacy as string).indexOf("\nvar __flowData=")).replace("__DATA__", JSON.stringify(map));
const old = new Function(`${runtime}return{__flowText,__flowCode,__flowHex,__flowIcon}`)() as {
  __flowText: (s: string) => string;
  __flowCode: (s: string, inLink: boolean) => string | null;
  __flowHex: (h: string) => string;
  __flowIcon: (p: string, code: boolean) => [number, string] | null;
};

const stat = (file: string): "file" | "dir" | null => {
  try {
    return fs.statSync(file).isDirectory() ? "dir" : "file";
  } catch {
    return null;
  }
};
const flowIcons = icons(map, stat);

// Paths that exist, paths that do not, bare names, and words that only look like paths.
const here = path.dirname(new URL(import.meta.url).pathname);
const texts = [
  "See src/features/flow.ts:12 and package.json.",
  `Open ${here}/ and ${here}/flow.ts:3:4, then ~/nope/missing.ts.`,
  "and/or http://x.com/a.ts Node.js console.log a.ts ./b/ ../c.json:1-9",
  "plain text with no path at all",
  "dist/out.log and build/",
  "",
];
const codes = ["a.ts", "console.log", "src/", "package.json", "foo", "x/y.json:7", "Node.js", "a b.ts", `${here}/flow.ts`];

describe("icons", () => {
  it("is the legacy patch's plain text", () => {
    for (const s of texts) expect(flowIcons.text(s)).toBe(old.__flowText(s));
  });

  it("is the legacy patch's inline code, in and out of links", () => {
    for (const s of codes) for (const inLink of [false, true]) expect(flowIcons.code(s, inLink)).toBe(old.__flowCode(s, inLink));
  });

  it("is the legacy patch's lookup and dimmed color", () => {
    for (const s of [...codes, "README", "src/x"]) for (const code of [false, true]) expect(flowIcons.icon(s, code)).toEqual(old.__flowIcon(s, code));
    for (const [, hex] of Object.values(map.icons)) expect(dimHex(hex)).toBe(old.__flowHex(hex));
  });
});

describe("tidy paths", () => {
  const plain = (s: string) => s.replace(/\x1b\]8;;[^\x07]*\x07/g, "").replace(/\x1b\[[\d;]*m/g, "");
  const tidyIcons = icons(map, stat, { tidy: true });

  it("shows the scratchpad and home folders short", () => {
    expect(shorten("/private/tmp/claude-503/s/960697872653/scratchpad/tiers/round1.png")).toBe("scratchpad/tiers/round1.png");
    expect(shorten("/tmp/claude-503/s/abc-1/scratchpad")).toBe("scratchpad");
    expect(shorten("/Users/me/Code/a.ts", "/Users/me")).toBe("~/Code/a.ts");
    expect(shorten("/Users/meow/a.ts", "/Users/me")).toBe("/Users/meow/a.ts");
    expect(shorten("/private/tmp/other/a.ts")).toBe("/private/tmp/other/a.ts");
  });

  it("paints the short path in one color and links the full one", () => {
    const full = "/private/tmp/claude-503/s/960697872653/scratchpad/tiers/round1.json";
    const out = tidyIcons.code(full, false)!;
    expect(plain(out)).toContain("  scratchpad/tiers/round1.json");
    expect(out).toContain(`file://${full}`);
    // The icon's color, then one for the whole path.
    expect([...out.matchAll(/\x1b\[38;2;/g)]).toHaveLength(2);
  });
});

describe("flow", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "flow-")), "map.json");
  fs.writeFileSync(file, JSON.stringify(map));
  const f = flow({ map: file });

  it("paints replies' text and code spans", () => {
    const tidyIcons = icons(map, stat, { tidy: true });
    expect(f.value?.["markdown.text"]?.("see a/b.ts", undefined)).toBe(tidyIcons.text("see a/b.ts"));
    expect(f.value?.["markdown.codespan"]?.("stock", { text: "a.ts", inLink: false })).toBe(tidyIcons.code("a.ts", false));
    expect(flow({ map: file, tidy: false }).value?.["markdown.text"]?.("see a/b.ts", undefined)).toBe(flowIcons.text("see a/b.ts"));
    expect(f.value?.["markdown.codespan"]?.("stock", { text: "foo", inLink: false })).toBe("stock");
  });

  it("curls the underline of file links only", () => {
    expect(f.value?.["link.underline"]?.("single", { link: "file:///a" })).toBe("curly");
    expect(f.value?.["link.underline"]?.("single", { link: "https://a" })).toBe("single");
  });

  it("gives stock back with no map", () => {
    const none = flow({ map: path.join(path.dirname(file), "missing.json") });
    expect(none.value?.["markdown.text"]?.("see a/b.ts", undefined)).toBe("see a/b.ts");
  });

  it("tints a mention with its icon's color, and leaves others alone", () => {
    const m = flowMentions({ map: file });
    const paint = (hex: string) => (s: string) => `<${hex}>${s}`;
    const got = m.props?.["prompt.mention"]?.({}, { text: "@src/a.ts", paint }) as { color: string; style: (s: string) => string };
    expect(got.color).toBe(old.__flowHex("#3b82f6"));
    expect(got.style("x")).toBe(`<${got.color}>x`);
    expect(m.props?.["prompt.mention"]?.({}, { text: "@someone", paint })).toEqual({});
  });
});
