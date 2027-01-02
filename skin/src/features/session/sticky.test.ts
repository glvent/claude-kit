import { describe, expect, it } from "vitest";
import { StickyPrompt } from "../../components/session/StickyPrompt.tsx";
import { stickyPrompt } from "./sticky.ts";

describe("stickyPrompt", () => {
  it("fills the sticky.prompt slot", () => {
    const f = stickyPrompt();
    expect(f.name).toBe("stickyPrompt");
    expect(f.fill?.["sticky.prompt"]).toBe(StickyPrompt);
  });
});
