import { render } from "ink-testing-library";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { click, hover, lastTree, resetHost } from "../../host/testing.tsx";
import { glyph } from "../../tokens/glyph.ts";
import { CodeBlock, CodeFold, folds, resetCodeFold } from "./CodeFold.tsx";
import type { CodeToken } from "./CodeFold.tsx";

const lines = (n: number) => Array.from({ length: n }, (_, i) => `const x${i + 1} = ${i + 1}`).join("\n");
const block = (n: number): CodeToken => ({ type: "code", raw: `\`\`\`ts\n${lines(n)}\n\`\`\``, text: lines(n), lang: "ts" });
// Stands for the engine: draws the token it is given, as the stock formatter does.
const stock = (token: CodeToken) => (next?: CodeToken) => <Text>{(next ?? token).text}</Text>;
const draw = (token: CodeToken) => <CodeFold token={token} stock={stock(token)} />;

const columns = Object.getOwnPropertyDescriptor(process.stdout, "columns");
beforeEach(() => {
  resetHost();
  resetCodeFold();
  Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
});
afterEach(() => {
  if (columns) Object.defineProperty(process.stdout, "columns", columns);
  else delete (process.stdout as { columns?: number }).columns;
});

describe("folds", () => {
  it("folds a block of more than 5 lines and keeps a block of 5", () => {
    expect(folds(lines(5))).toBe(false);
    expect(folds(lines(6))).toBe(true);
  });

  it("counts the lines a long line wraps to", () => {
    expect(folds("x".repeat(77 * 5))).toBe(false);
    expect(folds("x".repeat(77 * 5 + 1))).toBe(true);
  });
});

describe("CodeFold", () => {
  it("shows the first 5 lines of a long block, folded", () => {
    const app = render(draw(block(12)));
    expect(app.lastFrame()).toBe(lines(5));
  });

  it("unfolds on a click and folds again on the next", async () => {
    const app = render(draw(block(12)));
    await act(async () => click(0));
    expect(app.lastFrame()).toBe(lines(12));
    await act(async () => click(0));
    expect(app.lastFrame()).toBe(lines(5));
  });

  it("keeps each block's own state", async () => {
    const other = { ...block(12), raw: "other" };
    const app = render(
      <>
        {draw(block(12))}
        {draw(other)}
      </>,
    );
    await act(async () => click(0));
    expect(app.lastFrame()?.split("\n")).toHaveLength(12 + 5);
  });

  it("draws a short block as stock, with no click or hint", () => {
    const app = render(draw(block(5)));
    expect(app.lastFrame()).toBe(lines(5));
    expect(lastTree().some((r) => r.props.onClick !== undefined)).toBe(false);
  });

  it("shows the hint only under the pointer: the hidden lines folded, fold when open", async () => {
    const app = render(draw(block(12)));
    expect(app.lastFrame()).not.toContain("more lines");
    await act(async () => hover(0));
    expect(app.lastFrame()).toContain(`${glyph.codeFolded} 7 more lines`);
    expect(lastTree()[0]?.props.backgroundColor).toBe("userMessageBackgroundHover");
    await act(async () => click(0));
    expect(app.lastFrame()).toContain(`${glyph.codeOpen} fold`);
    await act(async () => hover(0, false));
    expect(app.lastFrame()).not.toContain("fold");
    expect(lastTree()[0]?.props.backgroundColor).toBeUndefined();
  });

  it("says 1 more line for a single hidden line", async () => {
    const app = render(draw(block(6)));
    await act(async () => hover(0));
    expect(app.lastFrame()).toMatch(/1 more line\s*$/);
  });
});

describe("CodeBlock", () => {
  it("folds a marked block and draws any other panel as a code panel", () => {
    const token = block(12);
    const folded = render(<CodeBlock token={{ ...token, fold: true }} stock={stock(token)} />);
    expect(folded.lastFrame()).toBe(lines(5));
    const plain = render(<CodeBlock token={{ ...token }} stock={stock(token)} />);
    expect(plain.lastFrame()?.split("\n")).toHaveLength(12);
  });
});
