import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotCodeFence, slotCodeTheme } from "./highlight.ts";

// Text cut from around the anchor in Claude Code 2.1.337.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/highlight.json", import.meta.url), "utf8")) as {
  slots: Record<"highlight" | "markdownHighlight", Cut>;
};

describe("slotCodeFence", () => {
  it("hands a reply's fence on through the shared cache, under its own key", () => {
    expect(slotCodeFence(slots.markdownHighlight.excerpt)).toContain(
      'highlight(T,C){let B=C?.language;/*claude-skin:codeFence*/return B?QCn(l,C?.fence?{supportsLanguage:u.supportsLanguage,highlight:($cs,$co)=>u.highlight($cs,{...$co,fence:C.fence})}:u,T,B,C?.work,C?.fence?(C?.theme??"")+"\\x00fence":C?.theme):T}',
    );
  });
});

describe("slotCodeTheme", () => {
  const { excerpt } = slots.highlight;

  it("hands the bundle the scope map, with the language, whether it is a fence and whether the theme is light", () => {
    expect(slotCodeTheme(excerpt)).toContain(
      'let y=__claudeSkin.value("code.theme",t?.theme&&NMe(t.theme)?f:h,{language:n,fence:t?.fence!==void 0,light:!!(t?.theme&&NMe(t.theme))});return a.children.map((p)=>m(p,y)).join("")}catch',
    );
  });

  it("returns null elsewhere and its own result unchanged", () => {
    const fence = slotCodeFence(slots.markdownHighlight.excerpt) as string;
    expect(slotCodeFence(fence)).toBe(fence);
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    const once = slotCodeTheme(excerpt) as string;
    expect(slotCodeTheme(once)).toBe(once);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
