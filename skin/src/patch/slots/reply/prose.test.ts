import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { slotListItemMarker } from "./bullets.ts";
import { features, patches, slotListProse, slotProse, slotQuoteProse } from "./prose.ts";

// Text cut from the markdown component, its list item renderer and its blockquote in Claude Code 2.1.337.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/prose.json", import.meta.url), "utf8")) as {
  slots: Record<"prose" | "list" | "quote", Cut>;
};

describe("slotProse", () => {
  const { excerpt } = slots.prose;
  const out = slotProse(excerpt) as string;
  const value =
    '__claudeSkin.value("markdown.prose",he,{kind:"prose",first:ie==="none"&&C===void 0&&B===void 0,promptMode:u,ansi:b,color:n,dimColor:l,italic:p,monochrome:a})';

  it("hands a prose run to the bundle, first only when nothing came before it and it is not streaming", () => {
    expect(out).toContain(`De=e(Yo,{dimColor:l,italic:p,monochrome:a,wrap:Z,children:${value}})`);
  });

  it("is stock with the slot taken out", () => {
    expect(out.replace(value, "he")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotProse(out)).toBe(out);
  });
});

describe("slotListProse", () => {
  const { excerpt } = slots.list;
  const out = slotListProse(excerpt) as string;
  const value =
    '__claudeSkin.value("markdown.prose",ee,{kind:"list",first:!1,promptMode:!1,ansi:!1,color:void 0,dimColor:m,italic:c,monochrome:!1})';

  it("hands a list item's text to the bundle", () => {
    expect(out).toContain(`e(Yo,{dimColor:m,italic:c,wrap:W,children:${value}})]},z))`);
  });

  it("is stock with the slot taken out", () => {
    expect(out.replace(value, "ee")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotListProse(out)).toBe(out);
  });

  it("finds its site after the list marker slot has run, in either order", () => {
    const both = slotListProse(slotListItemMarker(excerpt) as string) as string;
    expect(both).toBe(slotListItemMarker(out));
  });
});

describe("slotQuoteProse", () => {
  const { excerpt } = slots.quote;
  const out = slotQuoteProse(excerpt) as string;
  const ctx = '{kind:"quote",first:!1,promptMode:!1,ansi:!1,color:void 0,dimColor:a,italic:!1,monochrome:!1}';

  it("hands both of a blockquote's text elements to the bundle", () => {
    expect(out).toContain(`e(Yo,{dimColor:a,children:__claudeSkin.value("markdown.prose",N,${ctx})})`);
    expect(out).toContain(`e(Yo,{dimColor:a,children:__claudeSkin.value("markdown.prose",Fe.italic(ee),${ctx})})`);
  });

  it("is stock with the slot taken out", () => {
    const back = out
      .replace(`__claudeSkin.value("markdown.prose",N,${ctx})`, "N")
      .replace(`__claudeSkin.value("markdown.prose",Fe.italic(ee),${ctx})`, "Fe.italic(ee)");
    expect(back).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotQuoteProse(out)).toBe(out);
  });
});

describe("prose", () => {
  it("returns null elsewhere", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    const out = slotProse(slots.prose.excerpt) as string;
    for (const slot of features.flatMap((f) => f.slots ?? [])) expect(out).toContain(`("${slot}"`);
  });
});
