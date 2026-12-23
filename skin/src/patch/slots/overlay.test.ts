import { describe, expect, it } from "vitest";
import { features, patches, slotOverlay } from "./overlay.ts";

// The root container's call in Claude Code 2.1.337.
const excerpt = "let Fn;if(ne[184]!==Do)Fn=s(Fu,{container:pe,children:[Do,wn,xa,Fr,Ts]}),ne[189]=Fn;else Fn=ne[189];\nexport{Fn};\n";

describe("slotOverlay", () => {
  const out = slotOverlay(excerpt) as string;

  it("adds the overlay as the container's last child", () => {
    expect(out).toContain('s(Fu,{container:pe,children:[Do,wn,xa,Fr,Ts,__claudeSkin.fill("overlay",{},()=>null)]})');
    expect(out.replace(',__claudeSkin.fill("overlay",{},()=>null)', "")).toBe(excerpt);
  });

  it("matches identifiers with $", () => {
    const dollar = excerpt.replace("s(Fu,{container:pe,", "$s($Fu,{container:p$,");
    expect(slotOverlay(dollar)).toContain('$s($Fu,{container:p$,children:[Do,wn,xa,Fr,Ts,__claudeSkin.fill("overlay"');
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotOverlay("let a=1;\nexport{a};\n")).toBeNull();
    expect(slotOverlay(out)).toBe(out);
  });

  it("registers the slot", () => {
    expect(patches).toEqual([slotOverlay]);
    expect(features[0]?.slots).toEqual(["overlay"]);
  });
});
