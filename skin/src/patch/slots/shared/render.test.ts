import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { RENDER_COMPONENTS, features, slotPromptAbove, slotRender } from "./render.ts";

// Text cut from Claude Code 2.1.332.
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/shared/render.json", import.meta.url), "utf8")) as {
  slots: Record<"slotRender" | "slotPromptAbove", { module: string; excerpt: string }>;
};
const hook = slots.slotRender.excerpt;
const band = slots.slotPromptAbove.excerpt;

describe("slotRender", () => {
  const stock = "var NX=(o,s,l)=>Kst(o,s,l).node;";
  const routed = "var NX=(o,s,l)=>__claudeSkin.render(o,s,l,(o,s,l)=>Kst(o,s,l).node);";

  it("routes the render hook through the runtime, with the engine's hook as its stock", () => {
    const out = slotRender(hook) as string;
    expect(out).toContain(routed);
    expect(out.replace(routed, stock)).toBe(hook);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotRender(band)).toBeNull();
    expect(slotRender("var a=(o)=>b(o).node;\nexport{a};\n")).toBeNull();
    const out = slotRender(hook) as string;
    expect(slotRender(out)).toBe(out);
  });

  it("fails when the hook is there twice", () => {
    expect(() => slotRender(hook + hook)).toThrow("render hook: 2 matches in one module");
  });
});

describe("slotPromptAbove", () => {
  const site = "e(AC.AbovePromptSite,{survey:zt,working:ze,setInputValue:re.replaceValue,onHoldsBandChange:ft})";
  const slot = `__claudeSkin.fill("prompt.above",{draft:re},()=>${site})`;

  it("wraps the band with the prompt box's draft store", () => {
    const out = slotPromptAbove(band) as string;
    expect(out).toContain(`wo=${slot},Ut[10]=`);
    expect(out.replace(slot, site)).toBe(band);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotPromptAbove(hook)).toBeNull();
    expect(slotPromptAbove(`x=${site};\nexport{x};\n`)).toBeNull();
    const out = slotPromptAbove(band) as string;
    expect(slotPromptAbove(out)).toBe(out);
  });

  it("fails when the band's site moved or doubled", () => {
    expect(() => slotPromptAbove(band.replace("AbovePromptSite,{survey", "AbovePromptSite,{kind:1,survey"))).toThrow(
      "prompt band: expected one AbovePromptSite, found 0",
    );
    expect(() => slotPromptAbove(band + band)).toThrow("prompt band: 2 matches in one module");
  });
});

describe("the render features", () => {
  it("name one slot per hookable component", () => {
    expect(features[0]?.slots).toEqual(RENDER_COMPONENTS.map((c) => `render.${c}`));
    expect(features.map((f) => f.name)).toEqual(["render", "promptAbove"]);
  });
});
