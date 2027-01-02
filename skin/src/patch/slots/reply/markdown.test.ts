import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotMarkdownToken } from "./markdown.ts";

// Text cut from around the markdown component's token loop in Claude Code 2.1.332.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/markdown.json", import.meta.url), "utf8")) as {
  slots: Record<"markdown", Cut>;
};

describe("slotMarkdownToken", () => {
  const { excerpt } = slots.markdown;
  const out = slotMarkdownToken(excerpt) as string;

  it("hands each token to the bundle, then draws a panel token as its own block", () => {
    expect(out).toContain(
      'Q.forEach((Y,ee)=>{Y=__claudeSkin.value("markdown.token",Y,{promptMode:m});' +
        'if(Y.panel===true){se(__claudeSkin.fill("markdown.panel",{token:Y},(__t=Y)=>e(mo,{dimColor:l,italic:p,monochrome:a,' +
        'children:_h(Oz(__t,_,{listDepth:0,orderedListNumber:null,parent:null,highlight:v,glueProse:!1,linkCap:q,screenReader:B,promptMode:m,windowed:F}),"\\n")})),"block");return}' +
        'let ye=Y.type==="code"?N?.(Y):void 0;',
    );
  });

  it("is stock with the slots taken out", () => {
    const slot = out.slice(out.indexOf('Y=__claudeSkin.value("markdown.token"'), out.indexOf("let ye=Y.type"));
    expect(out.replace(slot, "")).toBe(excerpt);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    expect(slotMarkdownToken(out)).toBe(out);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    for (const slot of features.flatMap((f) => f.slots ?? [])) expect(out).toContain(`("${slot}"`);
  });
});

describe("slotMarkdownToken on 2.1.335", () => {
  const { slots: next } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/markdown.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"markdown", Cut>;
  };
  const { excerpt } = next.markdown;
  const out = slotMarkdownToken(excerpt) as string;

  it("puts the slot after the cached-elements prelude, before the token is drawn", () => {
    expect(out).toContain(
      "D.current={count:oe,last:M(tt,oe-1),listLayout:Bt,surroundings:Kr,elements:Y.slice(),prose:X,previous:Q,blankLineBefore:te};" +
        'Z=__claudeSkin.value("markdown.token",Z,{promptMode:u});' +
        'if(Z.panel===true){et(__claudeSkin.fill("markdown.panel",{token:Z},(__t=Z)=>e(Fo,{dimColor:l,italic:p,monochrome:a,' +
        'children:bh(I4(__t,S,{listDepth:0,orderedListNumber:null,parent:null,highlight:j,glueProse:!1,linkCap:F,screenReader:B,promptMode:u,windowed:H}),"\\n")})),"block");return}' +
        'let Ce=Z.type==="code"?V?.(Z):void 0;',
    );
  });

  it("is stock with the slots taken out", () => {
    const slot = out.slice(out.indexOf('Z=__claudeSkin.value("markdown.token"'), out.indexOf("let Ce=Z.type"));
    expect(out.replace(slot, "")).toBe(excerpt);
  });

  it("is idempotent", () => {
    expect(slotMarkdownToken(out)).toBe(out);
  });
});
