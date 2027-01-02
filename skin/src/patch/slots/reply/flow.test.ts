import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotLinkUnderline, slotMarkdownCode, slotMarkdownText, slotPromptMention } from "./flow.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patches made of the same text. The legacy runtime's icon map is
// stubbed out as __DATA__.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/flow.json", import.meta.url), "utf8")) as {
  slots: Record<"markdown" | "hover" | "mention", Cut>;
};

const apply = (src: string, fns = patches): string => fns.reduce((s, f) => f(s) ?? s, src);

/** Legacy's output without the runtime it appends. */
const bare = (legacy: string): string => {
  const at = legacy.indexOf("\nvar __flowData=");
  return at < 0 ? legacy : legacy.slice(0, at);
};

describe("slotMarkdownText and slotMarkdownCode", () => {
  const { excerpt, legacy } = slots.markdown;

  it("with the legacy choices are the legacy patch", () => {
    const out = apply(excerpt, [slotMarkdownText, slotMarkdownCode]);
    const asLegacy = out
      .replace('__claudeSkin.value("markdown.text",e)', "/*flow-icons*/__flowText(e)")
      .replace('return f?c:__claudeSkin.value("markdown.codespan",c,{text:e.text,inLink:o?.type==="link"})}', 'return(f?null:__flowCode(e.text,o?.type==="link"))??c}');
    expect(asLegacy).toBe(bare(legacy));
  });
});

describe("slotLinkUnderline", () => {
  const { excerpt, legacy } = slots.hover;

  it("with curly for file links is the legacy patch", () => {
    const out = slotLinkUnderline(excerpt) as string;
    const asLegacy = out
      .replace(
        'withUnderline(h,__csLink){if(__csLink!==void 0&&__claudeSkin.value("link.underline","single",{link:__csLink})==="curly")',
        'withUnderline(h,__flowLink){/*flow-hover*/if(typeof __flowLink==="string"&&__flowLink.startsWith("file:"))',
      );
    expect(asLegacy).toBe(legacy);
  });
});

describe("slotPromptMention", () => {
  const { excerpt, legacy } = slots.mention;

  it("sits where the legacy patch's color was", () => {
    const out = slotPromptMention(excerpt) as string;
    const asLegacy = out.replace(
      'color:"#7aa2f7",style:(x)=>Re.rgb(122,162,247)(x),...__claudeSkin.props("prompt.mention",{},{text:m[0],paint:(__c)=>(x)=>Re.hex(__c)(x)}),',
      '/*flow-mentions*/...((c)=>({color:c,style:(x)=>Re.hex(c)(x)}))(((h)=>h?__flowHex(h):"#7aa2f7")(__flowIcon(m[0].slice(1),!0)?.[1])),',
    );
    expect(asLegacy).toBe(bare(legacy));
  });
});

describe("the flow patches", () => {
  const all = Object.values(slots).map((s) => s.excerpt);

  it("return null elsewhere and their own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    for (const src of all) {
      const once = apply(src);
      expect(once).not.toBe(src);
      expect(apply(once)).toBe(once);
    }
  });

  it("throws when the hover pass is found but the pool is not", () => {
    const hover = slots.hover.excerpt.replace("underlineCache=new Map;", "underlineCache=new WeakMap;");
    expect(() => slotLinkUnderline(hover)).toThrow(/pool/);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    const out = all.map((s) => apply(s)).join("\n");
    for (const slot of features.flatMap((f) => f.slots ?? [])) expect(out).toContain(`("${slot}"`);
  });
});

describe("the flow patches on 2.1.335", () => {
  const next = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/flow.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"markdown" | "hover", Pick<Cut, "module" | "excerpt">>;
  };

  it("hands the plain text to the slot before the formatter styles it", () => {
    const out = slotMarkdownText(next.slots.markdown.excerpt) as string;
    expect(out).toContain('{if(o)return e;let a=Ut(__claudeSkin.value("markdown.text",e),n,r);return l||');
    expect(out.replace('__claudeSkin.value("markdown.text",e)', "e")).toBe(next.slots.markdown.excerpt);
  });

  it("gives the codespan slot the prompt flag and the parent link", () => {
    const out = slotMarkdownCode(next.slots.markdown.excerpt) as string;
    expect(out).toContain('return u?c:__claudeSkin.value("markdown.codespan",c,{text:e.text,inLink:o?.type==="link"})}case"em"');
    expect(out.replace('return u?c:__claudeSkin.value("markdown.codespan",c,{text:e.text,inLink:o?.type==="link"})', "return c")).toBe(
      next.slots.markdown.excerpt,
    );
  });

  it("threads the hovered link through the draw pass into the pool's underline", () => {
    const { excerpt } = next.slots.hover;
    const out = slotLinkUnderline(excerpt) as string;
    expect(out).toContain("function Jh(h,b,x,__csLink){");
    expect(out).toContain("x.withUnderline(H.styleId,__csLink)");
    expect(out).toContain("return Jh(h,F,P,A),F}");
    expect(out).toContain('withUnderline(h,__csLink){if(__csLink!==void 0&&__claudeSkin.value("link.underline","single",{link:__csLink})==="curly")return this.withCurly(h);');
    expect(out).toContain("let x=this.get(h).filter((P)=>P!==$g);");
    expect(out).toContain("this.underlineCache.clear(),this.curlyCache.clear(),");
    expect(slotLinkUnderline(out)).toBe(out);
  });

  it("is idempotent and returns null elsewhere", () => {
    for (const cut of Object.values(next.slots)) {
      const once = apply(cut.excerpt);
      expect(once).not.toBe(cut.excerpt);
      expect(apply(once)).toBe(once);
    }
  });
});
