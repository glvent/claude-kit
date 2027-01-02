import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotTaskNotice } from "./tasks.ts";

// The component whole, cut from Claude Code 2.1.332.
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/activity/tasks.json", import.meta.url), "utf8")) as {
  slots: Record<"slotTaskNotice", { module: string; excerpt: string }>;
};
const notice = slots.slotTaskNotice.excerpt;

describe("slotTaskNotice in 2.1.335", () => {
  const notice335 = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/activity/tasks.2.1.335.json", import.meta.url), "utf8")).slots.slotTaskNotice.excerpt as string;

  it("takes the summary from the local that holds its truncation", () => {
    const out = slotTaskNotice(notice335) as string;
    const stock = "e(ea,{glyph:!1?Be.pointer:bu,color:H,children:le})";
    const slot = `__claudeSkin.fill("task.notice",{summary:ur(PT(z)),color:H,duration:Number.isFinite(h)&&h>0?On(h):null,note:Y},()=>${stock})`;
    expect(out).toContain(`ne=${slot},B[24]=H`);
    expect(out.replace(slot, stock)).toBe(notice335);
    expect(slotTaskNotice(out)).toBe(out);
  });
});

describe("slotTaskNotice", () => {
  const stock = "e(Li,{glyph:!1?Me.pointer:Xc,color:B,children:ue})";
  const slot = `__claudeSkin.fill("task.notice",{summary:fr(aT(m)),color:B,duration:Number.isFinite(h)&&h>0?On(h):null,note:Z},()=>${stock})`;

  it("routes the bullet row through the slot, keeping the stock row as its default", () => {
    const out = slotTaskNotice(notice) as string;
    expect(out).toContain(`ye=${slot},N[20]=B`);
    expect(out.replace(slot, stock)).toBe(notice);
  });

  it("leaves what follows the component alone", () => {
    const after = 'function Dh(d){return e(Li,{glyph:Xc,color:B,children:ue})}\nexport{x};\n';
    const out = slotTaskNotice(notice.replace("function x(){}\nexport{x};\n", after)) as string;
    expect(out.endsWith(after)).toBe(true);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    const once = slotTaskNotice(notice) as string;
    expect(slotTaskNotice(once)).toBe(once);
  });

  it("fails when the component matched but its row did not", () => {
    expect(() => slotTaskNotice(notice.replace("{glyph:!1?", "{glyph:"))).not.toThrow();
    expect(() => slotTaskNotice(notice.replace(",color:B,children:ue}", ",children:ue}"))).toThrow("task notice: bullet row not found");
    expect(() => slotTaskNotice(notice.replace("`:null", "`:void 0"))).toThrow("task notice: duration not found");
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
