import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, logicFooterRow, slotAgentsHint, slotCycleHint, slotFooterMode, slotInterruptHint, slotModeLabel } from "./footer.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patches made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../fixtures/slots/footer.json", import.meta.url), "utf8")) as {
  slots: Record<"slotModeLabel" | "slotAgentsHint" | "slotInterruptHint" | "logicFooterRow", Cut>;
};

const unmark = (s: string, ...marks: string[]): string => marks.reduce((t, m) => t.replaceAll(m, ""), s);

describe("the mode label slots", () => {
  const { excerpt, legacy } = slots.slotModeLabel;
  const mode = (src: string): string => [slotModeLabel, slotFooterMode, slotCycleHint].reduce((s, f) => f(s) ?? s, src);

  it("route the label and suffix through values, and gate the box and cycle hint", () => {
    const out = mode(excerpt);
    expect(out).toContain('ze=__veneer.value("mode.label",ER(L),{mode:L})');
    expect(out).toContain('const Xe=__veneer.value("mode.suffix",z?"":" on")');
    expect(out).toContain('(__veneer.show("mode.cycleHint")?sh({chord:Io,action:"cycle",parens:!0,format:{keyCase:"lower"}}):"")');
    expect(out).toContain('children:__veneer.show("mode.cycleHint")&&Ra&&sl&&bl&&r(n,{dimColor:!0,children:[" ",e(Ce,');
    expect(out).toContain('Vd=__veneer.show("footer.mode")&&hp&&Wi?');
    expect(out).toContain('$d=__veneer.show("footer.mode")&&Wi&&yl?');
  });

  it("with the legacy choices filled in, is the legacy patches", () => {
    const out = mode(excerpt)
      .replace('__veneer.value("mode.label",ER(L),{mode:L})', 'ER(L).replace(" permissions","")')
      .replace('__veneer.value("mode.suffix",z?"":" on")', '""')
      .replace(/\(__veneer\.show\("mode\.cycleHint"\)\?sh\(\{[^}]*\{[^}]*\}\}\):""\)/, '""')
      .replace(/__veneer\.show\("mode\.cycleHint"\)&&Ra&&sl&&bl&&r\(n,\{dimColor:!0,children:\[" ",e\(Ce,\{[^}]*\{[^}]*\}\}\)\]\}\)/, "null")
      .replace(/__veneer\.show\("footer\.mode"\)&&hp&&Wi\?[^;]*?"mode"\):null/, "null")
      .replace(/__veneer\.show\("footer\.mode"\)&&Wi&&yl\?e\(g,\{flexShrink:0,children:e\(yO,\{mode:Wi,children:null\}\)\},"mode"\):null/, "null");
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
    expect(out).toContain('Qo=z||!__veneer.show("footer.agents")?null:');
    expect(out.replace(/Qo=z\|\|!__veneer\.show\("footer\.agents"\)\?null:[^;]*?" for agents"\]\}\)/, "Qo=null")).toBe(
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
    expect(out).toContain('&&__veneer.show("footer.interrupt")?[e(n,{dimColor:!0,children:e(Ce,{chord:L,action:"interrupt"');
    expect(out.replace(/h&&__veneer\.show\("footer\.interrupt"\)\?\[[^\]]*\]:\[\]/, "[]")).toBe(unmark(legacy, "/*hide-interrupt-hint*/"));
    expect(slotInterruptHint(out)).toBe(out);
    expect(slotInterruptHint("let a=1;\n")).toBeNull();
  });
});

describe("logicFooterRow", () => {
  const { excerpt, legacy } = slots.logicFooterRow;

  it("with the stock separator as the value, is the legacy patches", () => {
    const out = (logicFooterRow(excerpt) as string).replaceAll('__veneer.value("footer.separator"," \\u2022 ")', '" \\u2022 "');
    expect(out).toBe(unmark(legacy, "/*one-row-footer*/"));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(logicFooterRow("let a=1;\nexport{a};\n")).toBeNull();
    const out = logicFooterRow(excerpt) as string;
    expect(logicFooterRow(out)).toBe(out);
  });
});

describe("the footer features", () => {
  it("keep the legacy names, one module per patch", () => {
    expect(features.map((f) => [f.name, f.patches, f.unique])).toEqual([
      ["modeLabel", ["slotModeLabel", "slotFooterMode", "slotCycleHint"], true],
      ["agentsHint", ["slotAgentsHint"], true],
      ["interruptHint", ["slotInterruptHint"], true],
      ["footerRow", ["logicFooterRow"], true],
    ]);
  });
});
