import { describe, expect, it } from "vitest";
import { hangingIndent, hangMode } from "./hang.ts";

describe("hangingIndent", () => {
  it("hangs plain and streaming paragraphs", () => {
    expect(hangMode(undefined)).toBe("wrap-hang");
    expect(hangMode("wrap")).toBe("wrap-hang");
    expect(hangMode("wrap-stream")).toBe("wrap-stream-hang");
  });

  it("leaves other wrap modes alone", () => {
    expect(hangMode("truncate-end")).toBe("truncate-end");
  });

  it("fills the markdown.wrap slot", () => {
    const fill = hangingIndent().value?.["markdown.wrap"];
    expect(fill?.(undefined, { kind: "prose", promptMode: false })).toBe("wrap-hang");
  });
});
