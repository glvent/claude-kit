import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, slotSuggestionPath, slotSuggestionRows } from "./suggestions.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patch made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/suggestions.json", import.meta.url), "utf8")) as {
  slots: Record<"slotSuggestionRows" | "slotSuggestionPath", Cut>;
};

describe("slotSuggestionRows", () => {
  const { excerpt, legacy } = slots.slotSuggestionRows;
  const rows = '__claudeSkin.value("suggestions.rows",Nt,{rows:h})';
  const wrap = '__claudeSkin.show("suggestions.wrap")&&';

  it("routes the fullscreen budget through a value and the wrap flag through a gate", () => {
    const out = slotSuggestionRows(excerpt) as string;
    expect(out).toContain(`v=d?${rows}:Math.max(1,Math.min(Math.max(6,Math.floor(h/2)),h-3));`);
    expect(out).toContain(`,P=${wrap}x>=2,S=_-D,Re=I.map(`);
    expect(out.replace(rows, "Nt").replace(wrap, "")).toBe(excerpt);
  });

  it("with the legacy budget and the gate closed, is the legacy patch", () => {
    const out = slotSuggestionRows(excerpt) as string;
    expect(out.replace(rows, "Math.max(Nt,Math.min(8,h-5))").replace(`${wrap}x>=2`, "!1")).toBe(
      legacy.replace("/*more-suggestions*/", ""),
    );
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotSuggestionRows("var P=x>=2,Re=I.map((m)=>P?1:2);\nexport{P};\n")).toBeNull();
    const out = slotSuggestionRows(excerpt) as string;
    expect(slotSuggestionRows(out)).toBe(out);
  });

  it("fails when the budget is there but the wrap flag is not", () => {
    expect(() => slotSuggestionRows(excerpt.replace(",P=x>=2,", ",P=x>=3,"))).toThrow("suggestion rows: 0 matches for the wrap flag");
  });
});

describe("slotSuggestionPath", () => {
  const { excerpt, legacy } = slots.slotSuggestionPath;
  const slot = '__claudeSkin.value("suggestion.path",C.includes("/"),{text:C})';

  it("routes the '/' test through a value, with the row's text as ctx", () => {
    const out = slotSuggestionPath(excerpt) as string;
    expect(out).toContain(`x=${slot}||C.includes("\\\\")?Y1(C,L):Ct(C,L),`);
    expect(out.replace(slot, 'C.includes("/")')).toBe(excerpt);
  });

  it("with the legacy test as the value, is the legacy patch", () => {
    const out = slotSuggestionPath(excerpt) as string;
    expect(out.replace(slot, 'C.lastIndexOf("/")>0')).toBe(legacy.replace("/*slash-name-end*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotSuggestionPath('var a=b.includes("/");\nexport{a};\n')).toBeNull();
    const out = slotSuggestionPath(excerpt) as string;
    expect(slotSuggestionPath(out)).toBe(out);
  });
});

describe("the suggestions features", () => {
  it("keep the legacy names, one module per patch, and need no host binding", () => {
    expect(features).toEqual([
      { name: "suggestions", patches: ["slotSuggestionRows"], unique: true, slots: ["suggestions.rows", "suggestions.wrap"] },
      { name: "slashName", patches: ["slotSuggestionPath"], unique: true, slots: ["suggestion.path"] },
    ]);
  });
});
