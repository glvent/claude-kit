import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotArtifactsPill } from "./artifacts.ts";

// Text cut from around the anchor in Claude Code 2.1.337.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/artifacts.json", import.meta.url), "utf8")) as {
  slots: Record<"artifacts", Cut>;
};

describe("slotArtifactsPill", () => {
  const { excerpt } = slots.artifacts;

  it("gates the footer's artifacts hook", () => {
    expect(slotArtifactsPill(excerpt)).toContain('return L(Ue,Ze),(Pe(Se)??!1)&&__claudeSkin.show("footer.artifacts")}function RU(){');
  });

  it("returns null elsewhere and its own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    const once = slotArtifactsPill(excerpt) as string;
    expect(slotArtifactsPill(once)).toBe(once);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
