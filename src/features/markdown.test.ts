import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codePanel, loneCode } from "./markdown.ts";

const span = (text: string) => ({ type: "codespan", raw: `\`${text}\``, text });
const words = (text: string) => ({ type: "text", raw: text, text });
const para = (...tokens: { type: string; text?: string }[]) => ({ type: "paragraph", raw: "raw", tokens });

describe("loneCode", () => {
  it("turns a paragraph of one inline code span into a bash panel", () => {
    expect(loneCode(para(span("! cd ~/.claude && git stash pop")))).toEqual({
      type: "code",
      raw: "raw",
      text: "! cd ~/.claude && git stash pop",
      lang: "bash",
      panel: true,
    });
    expect(loneCode(para(span("ls"), words("  ")))?.text).toBe("ls");
  });

  it("leaves inline code inside a sentence, two spans, and other blocks alone", () => {
    expect(loneCode(para(words("Run "), span("ls")))).toBeUndefined();
    expect(loneCode(para(span("a"), words(" "), span("b")))).toBeUndefined();
    expect(loneCode(para(span(" ")))).toBeUndefined();
    expect(loneCode({ type: "code", text: "ls" })).toBeUndefined();
    expect(loneCode({ type: "heading", tokens: [span("ls")] })).toBeUndefined();
  });
});

describe("codePanel", () => {
  const token = codePanel().value?.["markdown.token"];

  it("swaps a lone span in replies but not in sent prompts", () => {
    const p = para(span("ls"));
    expect(token?.(p, { promptMode: false })).toMatchObject({ type: "code", panel: true });
    expect(token?.(p, { promptMode: true })).toBe(p);
    const other = para(words("hi"));
    expect(token?.(other, { promptMode: false })).toBe(other);
  });
});

describe("codePanel folding", () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n");
  const fenced = (n: number) => ({ type: "code", raw: `\`\`\`\n${lines(n)}\n\`\`\``, text: lines(n), lang: "" });
  const columns = Object.getOwnPropertyDescriptor(process.stdout, "columns");
  beforeEach(() => Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true }));
  afterEach(() => {
    if (columns) Object.defineProperty(process.stdout, "columns", columns);
    else delete (process.stdout as { columns?: number }).columns;
  });

  it("marks a long fenced block to draw as a folding panel", () => {
    const long = fenced(12);
    expect(codePanel().value?.["markdown.token"]?.(long, { promptMode: false })).toEqual({ ...long, panel: true, fold: true, frame: true });
    expect(codePanel({ frame: false }).value?.["markdown.token"]?.(long, { promptMode: false })).toEqual({ ...long, panel: true, fold: true });
  });

  it("frames a short fenced block, and leaves it alone with frame off", () => {
    const short = fenced(5);
    expect(codePanel().value?.["markdown.token"]?.(short, { promptMode: false })).toEqual({ ...short, panel: true, frame: true });
    expect(codePanel({ frame: false }).value?.["markdown.token"]?.(short, { promptMode: false })).toBe(short);
    const empty = { ...fenced(1), text: "  " };
    expect(codePanel().value?.["markdown.token"]?.(empty, { promptMode: false })).toBe(empty);
  });

  it("leaves short blocks, sent prompts and marked panels alone", () => {
    const token = codePanel({ frame: false }).value?.["markdown.token"];
    const short = fenced(5);
    expect(token?.(short, { promptMode: false })).toBe(short);
    const long = fenced(12);
    expect(token?.(long, { promptMode: true })).toBe(long);
    const panel = { ...long, panel: true };
    expect(token?.(panel, { promptMode: false })).toBe(panel);
  });

  it("folds nothing with fold off", () => {
    const long = fenced(12);
    expect(codePanel({ fold: false, frame: false }).value?.["markdown.token"]?.(long, { promptMode: false })).toBe(long);
    expect(codePanel({ fold: false }).value?.["markdown.token"]?.(long, { promptMode: false })).toEqual({ ...long, panel: true, frame: true });
  });

  it("fills markdown.panel and uses the host bindings its components need", () => {
    const f = codePanel();
    expect(Object.keys(f.fill ?? {})).toEqual(["markdown.panel"]);
    expect(f.host).toEqual(expect.arrayContaining(["jsx", "jsxs", "Box", "Text"]));
  });
});
