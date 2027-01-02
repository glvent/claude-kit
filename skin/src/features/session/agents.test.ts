import { describe, expect, it } from "vitest";
import { glyph } from "../../tokens/glyph.ts";
import { agentIcons, agentSummary } from "./agents.ts";

describe("the agents bundle features", () => {
  it("take the icons from the glyph tokens, not the spinner", () => {
    const icon = agentIcons().value?.["agent.icon"];
    expect(icon?.("⠋", { kind: "done" })).toBe(glyph.agentDone);
    expect(icon?.("⠙", { kind: "unread" })).toBe(glyph.agentUnread);
  });

  it("drop bold markers and backticks from a summary", () => {
    expect(agentSummary().value?.["agent.summary"]?.("**Fixed** the `claude-skin` build", undefined)).toBe("Fixed the claude-skin build");
  });
});
