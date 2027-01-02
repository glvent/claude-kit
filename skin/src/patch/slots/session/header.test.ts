import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, slotHeader, slotHeaderRows } from "./header.ts";

// Text cut from around each anchor in Claude Code 2.1.332.
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/host/2.1.332.json", import.meta.url), "utf8")) as {
  slots: { slotHeader: string; slotHeaderRows: string };
};

describe("slotHeader", () => {
  it("fills the empty header prop with the slot, passing the turn store", () => {
    const out = slotHeader(slots.slotHeader) as string;
    expect(out).toContain('onLinkNotOpened:e0,header:__claudeSkin.fill("header",{turn:Ws},()=>void 0),top:null,sidebar:hI,');
    expect(out.replace('__claudeSkin.fill("header",{turn:Ws},()=>void 0)', "void 0")).toBe(slots.slotHeader);
  });

  it("takes the last turn store before the slot", () => {
    const out = slotHeader(`{turn:AA,transcript:b,scope:c}\n${slots.slotHeader.replace("{turn:Ws,", "{turn:$z9,")}`) as string;
    expect(out).toContain('header:__claudeSkin.fill("header",{turn:$z9},()=>void 0)');
  });

  it("matches without the optional props between hideSticky and header", () => {
    const bare = slots.slotHeader.replace("isDialogAbovePrompt:mk,onLinkNotOpened:e0,", "");
    expect(slotHeader(bare)).toContain('hideSticky:sc.isTeammate,header:__claudeSkin.fill("header",{turn:Ws},()=>void 0),top:null');
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotHeader("var a={header:void 0};\nexport{a};\n")).toBeNull();
    // The literal is there, the props before it are not the layout's.
    expect(slotHeader("var a={x:1,header:void 0,top:null,sidebar:b};\nexport{a};\n")).toBeNull();
    const out = slotHeader(slots.slotHeader) as string;
    expect(slotHeader(out)).toBe(out);
  });

  it("fails when the turn store or the single slot cannot be told", () => {
    const noTurn = slots.slotHeader.slice(slots.slotHeader.indexOf("\n") + 1);
    expect(() => slotHeader(noTurn)).toThrow("header slot: turn store not found");
    expect(() => slotHeader(slots.slotHeader + noTurn)).toThrow("header slot: 2 matches in one module");
  });
});

describe("slotHeaderRows", () => {
  it("routes the reserved rows through the slot, keeping the stock number as its default", () => {
    const out = slotHeaderRows(slots.slotHeaderRows) as string;
    expect(out).toContain('at=B!=null&&Pt>=vio,ve=Pt-(at?__claudeSkin.value("header.rows",Jei):0),Xe;');
    expect(out.replace('__claudeSkin.value("header.rows",Jei)', "Jei")).toBe(slots.slotHeaderRows);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotHeaderRows("var a=b!=null&&c>=d,e=c-(a?f:0);\nexport{a};\n")).toBeNull();
    expect(slotHeaderRows("var q={hideSticky:1};\nexport{q};\n")).toBeNull();
    const out = slotHeaderRows(slots.slotHeaderRows) as string;
    expect(slotHeaderRows(out)).toBe(out);
  });

  it("needs the rows to be the same variable on both sides", () => {
    expect(slotHeaderRows(slots.slotHeaderRows.replace("ve=Pt-(", "ve=Oe-("))).toBeNull();
  });
});

describe("the header feature", () => {
  it("names both slots and needs every host binding the component reads", () => {
    expect(features).toEqual([
      {
        name: "header",
        patches: ["slotHeader", "slotHeaderRows"],
        unique: true,
        slots: ["header", "header.rows"],
        requires: ["host:react", "host:jsx", "host:ink", "host:terminal", "host:session", "host:git", "host:store", "host:appState", "host:prLink", "footerPr"],
      },
    ]);
  });
});
