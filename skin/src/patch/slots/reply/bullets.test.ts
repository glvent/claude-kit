import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotListItemMarker, slotListMarker, slotRowGlyph } from "./bullets.ts";

// Text cut from around the message row and the list_item formatter in Claude Code 2.1.337.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/bullets.json", import.meta.url), "utf8")) as {
  slots: Record<"row" | "listMarker" | "listItem", Cut>;
};

describe("slotRowGlyph", () => {
  const { excerpt } = slots.row;
  const out = slotRowGlyph(excerpt) as string;
  const slot =
    'if(c!==!1){c=__claudeSkin.value("row.glyph",c,{label:m});n=__claudeSkin.value("row.color",n,{label:m})}';

  it("hands a drawn glyph and its color to the bundle, with the row's label", () => {
    expect(out).toContain(`d=r===void 0?!1:r,c=i===void 0?Qf:i;${slot}const y=d?1:0;`);
  });

  it("is stock with the slot taken out", () => {
    expect(out.replace(slot, "")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotRowGlyph(out)).toBe(out);
  });
});

describe("slotListMarker", () => {
  const { excerpt } = slots.listMarker;
  const out = slotListMarker(excerpt) as string;
  const value = '${__claudeSkin.value("markdown.listMarker",d,{ordered:i!==null,depth:s,promptMode:u})}';

  it("hands the marker to the bundle at both places it is drawn", () => {
    expect(out).toContain(`let G=_?\`\${y}${value} \`:h;`);
    expect(out).toContain(`return _||A?\`\${y}${value}\${x}\${k}\`:k}`);
  });

  it("measures the hanging indent from the stock marker", () => {
    expect(out).toContain('h=y+uu(" ",se(d)+1),');
  });

  it("is stock with the slot taken out", () => {
    expect(out.replaceAll(value, "${d}")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotListMarker(out)).toBe(out);
  });
});

describe("slotListItemMarker", () => {
  const { excerpt } = slots.listItem;
  const out = slotListItemMarker(excerpt) as string;
  const value = '__claudeSkin.value("markdown.listMarker",n,{ordered:n!=="-",depth:p,promptMode:!1})';

  it("hands the marker cell's text to the bundle", () => {
    expect(out).toContain(`e(g,{width:N,flexShrink:0,children:e(o,{dimColor:m,italic:c,children:${value}})})`);
  });

  it("sizes the marker cell from the stock marker", () => {
    expect(out).toContain("let B=se(n)+1,");
  });

  it("is stock with the slot taken out", () => {
    expect(out.replace(value, "n")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotListItemMarker(out)).toBe(out);
  });
});

describe("bullets", () => {
  it("returns null elsewhere", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    const out = (slotRowGlyph(slots.row.excerpt) as string) + (slotListMarker(slots.listMarker.excerpt) as string) +
      (slotListItemMarker(slots.listItem.excerpt) as string);
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    for (const slot of features.flatMap((f) => f.slots ?? [])) expect(out).toContain(`("${slot}"`);
  });
});
