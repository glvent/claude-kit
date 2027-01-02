import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, logicDialogTitle, patches, slotPlanApproval, slotSelectRow } from "./planApproval.ts";

// The functions cut whole from Claude Code 2.1.337, and the select's text row.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/activity/planApproval.json", import.meta.url), "utf8")) as {
  slots: Record<"dialog" | "title" | "select", Cut>;
};

const count = (text: string, part: string) => text.split(part).length - 1;

describe("slotPlanApproval", () => {
  const out = slotPlanApproval(slots.dialog.excerpt) as string;

  it("asks for the frame before it builds the options", () => {
    expect(out.indexOf('__claudeSkin.value("plan.frame",!1,{requestSource:')).toBeGreaterThan(0);
    expect(out.indexOf('__claudeSkin.value("plan.options",')).toBeGreaterThan(out.indexOf('__claudeSkin.value("plan.frame",'));
  });

  it("fills the scrolling part once and keeps the stock one for an unframed dialog", () => {
    expect(count(out, '__claudeSkin.fill("plan.body",')).toBe(1);
    expect(out).toMatch(/\(\(__stock\)=>__csFrame\?__claudeSkin\.fill\("plan\.body",\{marginTop:[$\w]+\},__stock\):__stock\(\)\)\(\(\)=>/);
    expect(out).toContain('title:__csFrame?"":"Ready to code?"');
  });

  it("lets a framed plan be shorter than the screen", () => {
    expect(out).toMatch(/\.\.\.\(__csFrame\?\{maxHeight:[$\w]+\?Math\.max\(1,[^{]*?"plan\.bodyRows"/);
    expect(out).toMatch(/:\{height:[$\w]+\?[$\w]+:void 0\}\),stickyScroll/);
  });

  it("leaves the question and the editor hint out of the frame", () => {
    expect(out).toMatch(/children:\[!__csFrame&&[$\w]+\([$\w]+,\{children:"Would you like to proceed\?"\}\)/);
    expect(out).toMatch(/!__csFrame&&[$\w]+&&![$\w]+&&[$\w]+\([$\w]+,\{marginTop:1,children:[$\w]+\([$\w]+,\{editorName:/);
  });

  it("throws when the dialog changed under it", () => {
    expect(() => slotPlanApproval(slots.dialog.excerpt.replace("Would you like to proceed?", "Go on?"))).toThrow("choices part");
  });
});

describe("logicDialogTitle", () => {
  it("drops the title row only when nothing is in it", () => {
    const out = logicDialogTitle(slots.title.excerpt) as string;
    expect(out).toMatch(/=[$\w]+===""&&![$\w]+\.length&&![$\w]+\?null:[$\w]+\([$\w]+,\{paddingX:/);
  });
});

describe("slotSelectRow", () => {
  const out = slotSelectRow(slots.select.excerpt) as string;

  it("draws an option's own row, with the stock row behind it", () => {
    expect(out).toMatch(/if\(([$\w]+)\.row\)return __claudeSkin\.fill\("select\.row",\1,\(\)=>[$\w]+\([$\w]+,\{\.\.\.\1,row:void 0\}\)\);/);
  });

  it("passes the row from both kinds of option, and the typed text from an input", () => {
    expect(count(out, "row:void 0")).toBe(1);
    expect(out).toMatch(/\{row:[$\w]+\.row,rowValue:[$\w]+,isFocused:/);
    expect(out).toMatch(/row:[$\w]+\.row,children:\[/);
  });

  it("leaves the number out and starts the images where the row says", () => {
    expect(out).toMatch(/=![$\w]+&&![$\w]+\.row&&/);
    expect(out).toMatch(/\.row\?\.indent\?\?\(/);
  });
});

describe("planApproval patches", () => {
  const cuts: [(src: string) => string | null, string][] = [
    [slotPlanApproval, slots.dialog.excerpt],
    [logicDialogTitle, slots.title.excerpt],
    [slotSelectRow, slots.select.excerpt],
  ];

  it("return null elsewhere and their own result unchanged", () => {
    for (const [patch, excerpt] of cuts) {
      expect(patch("let a=1;\nexport{a};\n")).toBeNull();
      const once = patch(excerpt) as string;
      expect(once).not.toBe(excerpt);
      expect(patch(once)).toBe(once);
    }
  });

  it("are named in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
