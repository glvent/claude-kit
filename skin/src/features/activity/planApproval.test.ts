import { describe, expect, it } from "vitest";
import { planApproval, planOptions, planText } from "./planApproval.ts";

describe("planOptions", () => {
  const modes = { "yes-bypass": "bypassPermissions", "yes-default": "default" };

  it("names the mode each choice continues in and marks the one that skips permissions", () => {
    const rows = planOptions([{ value: "yes-bypass" }, { value: "yes-default" }], modes).map((o) => o.row);
    expect(rows[0]).toMatchObject({ label: "Approve, bypass permissions", danger: true });
    expect(rows[1]?.label).toBe("Approve, ask before each edit");
    expect(rows[1]?.danger).toBeUndefined();
  });

  it("keeps how full the context is on a choice that clears it", () => {
    const label = "Yes, clear context (34% used) and auto-accept edits";
    expect(planOptions([{ value: "yes-accept-edits", label }])[0]?.row?.label).toBe("Approve, clear context (34% used), accept edits");
  });

  it("moves the feedback hint from the option to its row", () => {
    const [option] = planOptions([{ value: "no", description: "shift+tab to approve with this feedback" }]);
    expect(option).not.toHaveProperty("description");
    expect(option?.row).toMatchObject({ input: true, hint: "shift+tab approves with this feedback" });
    expect(planOptions([{ value: "no" }])[0]?.row?.hint).toBeUndefined();
  });

  it("returns an option it does not know unchanged", () => {
    const option = { value: "something-new", label: "New" };
    expect(planOptions([option])[0]).toBe(option);
  });
});

describe("planText", () => {
  it("puts a bold heading right above its text, one blank row after the last section", () => {
    expect(planText("# Title\n\n## Context\n\nWhy.\n## Changes\n\n- one\n")).toBe("**Title**\n\n**Context**\nWhy.\n\n**Changes**\n- one\n");
  });

  it("leaves code alone, whatever it looks like", () => {
    const code = "```sh\n# not a heading\n\nls\n```";
    expect(planText(code)).toBe(code);
    expect(planText("````md\n```\n# a\n```\n````")).toBe("````md\n```\n# a\n```\n````");
  });

  it("keeps the blank row where the next line would read differently without it", () => {
    for (const next of ["---", "3. three", "| a | b |", "<b>x</b>", "    code"]) expect(planText(`## H\n\n${next}`)).toBe(`**H**\n\n${next}`);
    expect(planText("## H\n\n1. one")).toBe("**H**\n1. one");
  });

  it("does not nest bold in a heading that has some, and drops closing marks", () => {
    expect(planText("## Use **one** file ##")).toBe("**Use one file**");
  });
});

describe("planApproval", () => {
  const frame = planApproval().value?.["plan.frame"];

  it("frames only the plain dialog", () => {
    expect(frame?.(false, { yesOrNoOnly: false, screenReader: false })).toBe(true);
    expect(frame?.(false, { yesOrNoOnly: true, screenReader: false })).toBe(false);
    expect(frame?.(false, { yesOrNoOnly: false, screenReader: true })).toBe(false);
    expect(frame?.(false, { requestSource: {}, yesOrNoOnly: false, screenReader: false })).toBe(false);
  });
});
