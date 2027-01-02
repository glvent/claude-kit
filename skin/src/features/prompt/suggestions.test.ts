import { describe, expect, it } from "vitest";
import { slashName, suggestions } from "./suggestions.ts";

describe("the suggestions bundle features", () => {
  it("list 8 fullscreen rows, fewer on a short terminal, never fewer than stock", () => {
    const rows = suggestions().value?.["suggestions.rows"];
    expect(rows?.(5, { rows: 40 })).toBe(8);
    expect(rows?.(5, { rows: 11 })).toBe(6);
    expect(rows?.(5, { rows: 8 })).toBe(5);
    expect(suggestions().gate?.["suggestions.wrap"]?.(true, undefined)).toBe(false);
  });

  it("count a '/' as a path only past the first character", () => {
    const path = slashName().value?.["suggestion.path"];
    expect(path?.(true, { text: "/plugin:skill" })).toBe(false);
    expect(path?.(true, { text: "/a/b/c" })).toBe(true);
    expect(path?.(true, { text: "src/x.ts" })).toBe(true);
    expect(path?.(false, { text: "plain" })).toBe(false);
  });
});
