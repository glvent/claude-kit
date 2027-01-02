import { describe, expect, it } from "vitest";
import fs from "node:fs";
import {
  features,
  logicFooterRow,
  slotAgentsHint,
  slotCycleHint,
  slotFooterMode,
  slotFooterPr,
  slotFooterPrLink,
  slotInterruptHint,
  slotModeLabel,
  slotShellHint,
} from "./footer.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patches made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
// Cuts for slots with no legacy patch.
type Bare = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/footer.json", import.meta.url), "utf8")) as {
  slots: Record<"slotModeLabel" | "slotAgentsHint" | "slotInterruptHint" | "logicFooterRow", Cut> &
    Record<"slotFooterPr" | "slotFooterPrLink", Bare>;
};

const unmark = (s: string, ...marks: string[]): string => marks.reduce((t, m) => t.replaceAll(m, ""), s);

describe("the mode label slots", () => {
  const { excerpt, legacy } = slots.slotModeLabel;
  const mode = (src: string): string => [slotModeLabel, slotFooterMode, slotCycleHint].reduce((s, f) => f(s) ?? s, src);

  it("route the label and suffix through values, and gate the box and cycle hint", () => {
    const out = mode(excerpt);
    expect(out).toContain('ze=__claudeSkin.value("mode.label",ER(L),{mode:L})');
    expect(out).toContain('const Xe=__claudeSkin.value("mode.suffix",z?"":" on")');
    expect(out).toContain('(__claudeSkin.show("mode.cycleHint")?sh({chord:Io,action:"cycle",parens:!0,format:{keyCase:"lower"}}):"")');
    expect(out).toContain('children:__claudeSkin.show("mode.cycleHint")&&Ra&&sl&&bl&&r(n,{dimColor:!0,children:[" ",e(Ce,');
    expect(out).toContain('Vd=__claudeSkin.show("footer.mode")&&hp&&Wi?');
    expect(out).toContain('$d=__claudeSkin.show("footer.mode")&&Wi&&yl?');
  });

  it("with the legacy choices filled in, is the legacy patches", () => {
    const out = mode(excerpt)
      .replace('__claudeSkin.value("mode.label",ER(L),{mode:L})', 'ER(L).replace(" permissions","")')
      .replace('__claudeSkin.value("mode.suffix",z?"":" on")', '""')
      .replace(/\(__claudeSkin\.show\("mode\.cycleHint"\)\?sh\(\{[^}]*\{[^}]*\}\}\):""\)/, '""')
      .replace(/__claudeSkin\.show\("mode\.cycleHint"\)&&Ra&&sl&&bl&&r\(n,\{dimColor:!0,children:\[" ",e\(Ce,\{[^}]*\{[^}]*\}\}\)\]\}\)/, "null")
      .replace(/__claudeSkin\.show\("footer\.mode"\)&&hp&&Wi\?[^;]*?"mode"\):null/, "null")
      .replace(/__claudeSkin\.show\("footer\.mode"\)&&Wi&&yl\?e\(g,\{flexShrink:0,children:e\(yO,\{mode:Wi,children:null\}\)\},"mode"\):null/, "null");
    expect(out).toBe(unmark(legacy, "/*slim-mode*/", "/*slim-cycle*/", "/*hide-mode-label*/"));
  });

  it("return null elsewhere and their own result unchanged", () => {
    for (const f of [slotModeLabel, slotFooterMode, slotCycleHint]) expect(f("let a=1;\nexport{a};\n")).toBeNull();
    const out = mode(excerpt);
    for (const f of [slotModeLabel, slotFooterMode, slotCycleHint]) expect(f(out)).toBe(out);
  });
});

describe("slotAgentsHint", () => {
  const { excerpt, legacy } = slots.slotAgentsHint;

  it("gates the hint, with the gate closed the legacy patch", () => {
    const out = slotAgentsHint(excerpt) as string;
    expect(out).toContain('Qo=z||!__claudeSkin.show("footer.agents")?null:');
    expect(out.replace(/Qo=z\|\|!__claudeSkin\.show\("footer\.agents"\)\?null:[^;]*?" for agents"\]\}\)/, "Qo=null")).toBe(
      unmark(legacy, "/*hide-agents-hint*/"),
    );
    expect(slotAgentsHint(out)).toBe(out);
    expect(slotAgentsHint("let a=1;\n")).toBeNull();
  });
});

describe("slotInterruptHint", () => {
  const { excerpt, legacy } = slots.slotInterruptHint;

  it("gates the hint, with the gate closed the legacy patch", () => {
    const out = slotInterruptHint(excerpt) as string;
    expect(out).toContain('&&__claudeSkin.show("footer.interrupt")?[e(n,{dimColor:!0,children:e(Ce,{chord:L,action:"interrupt"');
    expect(out.replace(/h&&__claudeSkin\.show\("footer\.interrupt"\)\?\[[^\]]*\]:\[\]/, "[]")).toBe(unmark(legacy, "/*hide-interrupt-hint*/"));
    expect(slotInterruptHint(out)).toBe(out);
    expect(slotInterruptHint("let a=1;\n")).toBeNull();
  });
});

describe("slotFooterPr", () => {
  const { excerpt } = slots.slotFooterPr;

  it("gates the status row's PR part and changes nothing else", () => {
    const out = slotFooterPr(excerpt) as string;
    expect(out).toContain('gt=__claudeSkin.show("footer.pr")&&Xe&&(ft!==null||at);');
    expect(out.replace('__claudeSkin.show("footer.pr")&&', "")).toBe(excerpt);
    expect(slotFooterPr(out)).toBe(out);
    expect(slotFooterPr("let a=1;\n")).toBeNull();
  });
});

describe("slotFooterPrLink", () => {
  const { excerpt } = slots.slotFooterPrLink;

  it("gates the PR's footer link and changes nothing else", () => {
    const out = slotFooterPrLink(excerpt) as string;
    expect(out).toContain('function TZs(o,i){if(!o||!i||!__claudeSkin.show("footer.prLink"))return null;');
    expect(out.replace('||!__claudeSkin.show("footer.prLink")', "")).toBe(excerpt);
    expect(slotFooterPrLink(out)).toBe(out);
    expect(slotFooterPrLink("let a=1;\n")).toBeNull();
  });
});

describe("logicFooterRow", () => {
  const { excerpt, legacy } = slots.logicFooterRow;

  it("with the stock separator as the value, is the legacy patches", () => {
    const out = (logicFooterRow(excerpt) as string).replaceAll('__claudeSkin.value("footer.separator"," \\u2022 ")', '" \\u2022 "');
    expect(out).toBe(unmark(legacy, "/*one-row-footer*/"));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(logicFooterRow("let a=1;\nexport{a};\n")).toBeNull();
    const out = logicFooterRow(excerpt) as string;
    expect(logicFooterRow(out)).toBe(out);
  });
});

describe("logicFooterRow on 2.1.335", () => {
  const next = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/footer.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"logicFooterRow", Bare>;
  };
  const { excerpt } = next.slots.logicFooterRow;
  const out = logicFooterRow(excerpt) as string;
  const sep = '__claudeSkin.value("footer.separator"," \\u2022 ")';

  it("puts the hint and status in one row when the column has no trailing false child", () => {
    expect(out).toContain('ci=r(g,{flexDirection:"row",flexShrink:1,paddingBottom:Xr,children:[e(g,{flexShrink:0,marginLeft:-Kr');
    expect(out).toContain("marginLeft:-Kr,marginRight:Kr,children:Ml}),Wr]})");
  });

  it("ends the hint's returns with the separator and drops its blank rows", () => {
    expect(out).toContain(`return e(g,{height:1,overflow:"hidden",children:[Yl,e(n,{dimColor:!0,children:${sep}})]});let`);
    expect(out).toContain(`,Hp,e(n,{dimColor:!0,children:${sep}})]})}let hl=Rn.map(`);
    expect(out).toContain(`children:bl})}),e(n,{dimColor:!0,children:${sep}})]});return r(de,{children:[lp,`);
    expect(out).not.toContain('return yo?e(n,{children:" "}):null');
    expect(out).toContain("if(dm)return null;");
  });

  it("returns its own result unchanged", () => {
    expect(logicFooterRow(out)).toBe(out);
  });
});

describe("slotShellHint", () => {
  // Cut from Claude Code 2.1.337's prompt footer.
  const excerpt =
    'if(L(Ni,La),U==="bash"){let Js;if(Oo[21]===R)Js=e(o,{color:"bashBorder",children:"! for shell mode"}),Oo[21]=Js;else Js=Oo[21];return Js}';
  // The other footers' copies of the hint, which the slot leaves alone.
  const other = 'ft?e(o,{color:"bashBorder",children:"! for shell mode"}):null';

  it("gates the hint in shell mode", () => {
    const out = slotShellHint(excerpt) as string;
    expect(out).toContain('Js=(__claudeSkin.show("footer.shell")?e(o,{color:"bashBorder",children:"! for shell mode"}):null),Oo[21]=Js;');
    expect(slotShellHint(out)).toBe(out);
  });

  it("returns null elsewhere, and for the other footers' copies", () => {
    expect(slotShellHint("let a=1;")).toBeNull();
    expect(slotShellHint(other)).toBeNull();
  });
});

describe("the footer features", () => {
  it("keep the legacy names, one module per patch", () => {
    expect(features.map((f) => [f.name, f.patches, f.unique])).toEqual([
      ["modeLabel", ["slotModeLabel", "slotFooterMode", "slotCycleHint"], true],
      ["agentsHint", ["slotAgentsHint"], true],
      ["interruptHint", ["slotInterruptHint"], true],
      ["shellHint", ["slotShellHint"], true],
      ["footerPr", ["slotFooterPr", "slotFooterPrLink"], true],
      ["footerRow", ["logicFooterRow"], true],
    ]);
  });
});
