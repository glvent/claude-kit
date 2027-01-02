import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotProseWrap, slotWrapHang } from "./hang.ts";
import { slotProse } from "./prose.ts";

// Text cut from Ink's text layout and paint, and from the markdown component, in Claude Code 2.1.337.
type Cut = { module: string; excerpts: string[] };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/hang.json", import.meta.url), "utf8")) as {
  slots: Record<"ink" | "prose", Cut>;
};
const join = (c: Cut): string => c.excerpts.join("\n;\n");

describe("slotWrapHang", () => {
  const src = join(slots.ink);
  const out = slotWrapHang(src) as string;

  it("adds both hanging modes to the Text wrap styles", () => {
    expect(out).toContain('wrap:ei("wrap"),"wrap-hang":ei("wrap-hang"),"wrap-stream-hang":ei("wrap-stream-hang"),"wrap-trim":ei("wrap-trim")');
  });

  it("counts a hanging wrap as wrapping, which cuts no content", () => {
    expect(out).toContain('h.setCutsContent(P!=="wrap"&&P!=="wrap-hang"||H!==void 0)');
    expect(out).toContain('h==="wrap-stream"||h==="wrap-hang"||h==="wrap-stream-hang"}');
  });

  it("wraps a line that does not fit 2 columns narrower, and measures it with the indent", () => {
    expect(out).toContain("function $claudeSkinHang($t,$w,$i){let $r=ya.wrap($t,$w);if($w<8||!$r.includes(\"\\n\"))return $r;$r=ya.wrap($t,$w-2);");
    expect(out).toContain('function Eg(h,b,v){if(v==="wrap-hang")return h.map(($l)=>$claudeSkinHang($l,b,!1));');
    expect(out).toContain('function Mc(h,b,v="wrap"){if(v==="wrap-hang"||v==="wrap-stream-hang")return h.split("\\n").map(($l)=>$claudeSkinHang($l,b,!0)).join("\\n");');
  });

  it("streams a hanging paragraph like a plain one", () => {
    expect(out).toContain('let k=v==="wrap-stream"||v==="wrap-stream-hang";');
    expect(out).toContain('let P=k?(v==="wrap-stream"?"wrap":"wrap-hang"):v,');
    expect(out).toContain('if(P==="wrap-stream"||P==="wrap-stream-hang"){let Z=Tg(H,b,v,P==="wrap-stream"?"wrap":"wrap-hang");');
  });

  it("paints continuation rows indented and marks them", () => {
    expect(out).toContain('Z=K==="wrap-stream"||K==="wrap-stream-hang"||');
    expect(out).toContain(
      'if((K==="wrap-hang"||K==="wrap-stream-hang")&&ee)Q=Q.split("\\n").map(($r,$i)=>ee[$i]?"  "+$r:$r).join("\\n"),ee=ee.map(($x)=>$x?$x|4:$x);return{text:yA(h,Q,ee),softWrap:ee}}',
    );
  });

  it("starts a marked row's selection after the indent", () => {
    expect(out).toContain("U.softWrap[H+ue]=le===Cn.HardBreak||le===void 0?0:((le&3)===Cn.ContinuationElidedSep?ce|ds:ce)+(le&4?2:0),ce=ku(fe,ae)");
  });

  it("starts a soft-wrapped row's highlight where a copy starts, past the indent", () => {
    expect(out).toContain(
      "let Y=K===P.row?Math.max(P.col,W.lo):W.lo,Z=K===H.row?Math.min(H.col,U-1,W.hi):W.hi;" +
        "{let $sw=h.softWrap[K],$c=$sw&32767;if($sw>0&&$c>=W.lo&&$c<=W.hi)Y=Math.max(Y,$c)}Hu(h,K,Y,Z+1,",
    );
  });

  it("is idempotent", () => {
    expect(slotWrapHang(out)).toBe(out);
  });
});

describe("slotProseWrap", () => {
  const src = join(slots.prose);
  const out = slotProseWrap(src) as string;
  const value = '__claudeSkin.value("markdown.wrap",Z,{kind:"prose",promptMode:u})';

  it("hands a paragraph's wrap mode to the bundle, plain and colored", () => {
    expect(out).toContain(`De=e(Yo,{dimColor:l,italic:p,monochrome:a,wrap:${value},children:he})`);
    expect(out).toContain(`s(o,{color:n,wrap:${value},children:[De,Be]})`);
  });

  it("is stock with the slot taken out", () => {
    expect(out.replaceAll(value, "Z")).toBe(src);
  });

  it("is idempotent", () => {
    expect(slotProseWrap(out)).toBe(out);
  });

  it("finds its site after the prose slot has run, in either order", () => {
    expect(slotProseWrap(slotProse(src) as string)).toBe(slotProse(out));
  });
});

describe("hang", () => {
  it("returns null elsewhere", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
  });

  it("asks for the Ink modes before the slot that uses them", () => {
    expect(features.find((f) => f.name === "proseWrap")?.requires).toEqual(["wrapHang"]);
  });
});
