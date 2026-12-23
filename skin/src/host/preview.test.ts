import { describe, expect, it } from "vitest";
import { resolve, theme } from "./preview.tsx";

describe("resolve", () => {
  it("maps theme keys, keeps ink's own colors, and drops keys the theme leaves unset", () => {
    Object.assign(theme, { claude: "#6a9bcc" });
    expect(resolve("claude")).toBe("#6a9bcc");
    expect(resolve("#123456")).toBe("#123456");
    expect(resolve("redBright")).toBe("redBright");
    expect(resolve("permission")).toBeUndefined();
    expect(resolve(undefined)).toBeUndefined();
  });
});
