import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotExitResumeHint } from "./exit.ts";

// Text cut from around the anchor in Claude Code 2.1.337.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/shared/exit.json", import.meta.url), "utf8")) as {
  slots: Record<"exit", Cut>;
};

describe("slotExitResumeHint", () => {
  const { excerpt } = slots.exit;

  it("asks the gate before printing either resume hint", () => {
    const out = slotExitResumeHint(excerpt) as string;
    expect(out).toContain('printResumeHint(){if(this.resumeHintPrinted)return;if(!__claudeSkin.show("exit.resumeHint"))return;if(this.cloudQuit');
  });

  it("returns null elsewhere and its own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    const once = slotExitResumeHint(excerpt) as string;
    expect(slotExitResumeHint(once)).toBe(once);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
