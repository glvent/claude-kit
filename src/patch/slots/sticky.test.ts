import { describe, expect, it } from "vitest";
import { features, patches, slotStickyPrompt } from "./sticky.ts";

const stock = "e(Eg,{text:Zo.text,onClick:Zo.scrollTo,leftMargin:fn})";
const src = `let Lr;if(ne[73]!==Zo||ne[74]!==fn)Lr=Zo&&${stock},ne[73]=Zo;else Lr=ne[75];`;

describe("slotStickyPrompt", () => {
  it("routes the pinned row through the slot, keeping the stock row as its default", () => {
    const out = slotStickyPrompt(src) as string;
    const slot = `__claudeSkin.fill("sticky.prompt",{text:Zo.text,onClick:Zo.scrollTo,leftMargin:fn},()=>${stock})`;
    expect(out).toContain(`Lr=Zo&&${slot},ne[73]`);
    expect(out.replace(slot, stock)).toBe(src);
    expect(slotStickyPrompt(out)).toBe(out);
  });

  it("returns null elsewhere", () => {
    expect(slotStickyPrompt("function x(){}")).toBeNull();
  });

  it("is one feature", () => {
    expect(patches).toEqual([slotStickyPrompt]);
    expect(features.map((f) => f.slots)).toEqual([["sticky.prompt"]]);
  });
});
