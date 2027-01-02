import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { runInNewContext } from "node:vm";
import { features, patches, slotModeIcon, slotPlaceholder, slotShellPrefix, slotPromptBand, slotPromptBanner, slotPromptPointer, slotPromptRow, slotPromptWrap } from "./prompt.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patches made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/prompt.json", import.meta.url), "utf8")) as {
  slots: Record<"slotPromptPointer" | "slotPromptBand" | "slotPromptInput" | "slotPlaceholder", Cut>;
};

const unmark = (s: string, ...marks: string[]): string => marks.reduce((t, m) => t.replaceAll(m, ""), s);
const input = (src: string): string => [slotPromptWrap, slotModeIcon, slotPromptRow].reduce((s, f) => f(s) ?? s, src);

describe("slotPromptPointer", () => {
  const { excerpt, legacy } = slots.slotPromptPointer;

  it("gates the pointer and its space, and with the gate closed is the legacy patch", () => {
    const out = slotPromptPointer(excerpt) as string;
    expect(out).toContain('r(ie,{children:__claudeSkin.show("prompt.pointer")?[Me.pointer,"\\xA0"]:[]})');
    expect(out.replace('__claudeSkin.show("prompt.pointer")?[Me.pointer,"\\xA0"]:[]', "[]")).toBe(unmark(legacy, "/*no-pointer*/"));
  });
});

describe("slotPromptBand", () => {
  const { excerpt, legacy } = slots.slotPromptBand;

  it("routes the band style through props, and with the bar's fill is the legacy patch", () => {
    const out = slotPromptBand(excerpt) as string;
    expect(out).toContain(
      'return __claudeSkin.props("prompt.band",{borderColor:o(e),borderStyle:undefined,borderLeft:!1,borderRight:!1,borderBottom:!0})}',
    );
    const filled = out.replace(
      /return __claudeSkin\.props\("prompt\.band",\{(borderColor:o\(e\)),[^}]*\}\)/,
      'return{$1,backgroundColor:"userMessageBackground",paddingX:1,minHeight:1}',
    );
    expect(filled).toBe(unmark(legacy, "/*prompt-fill*/"));
  });

  it("leaves fullscreen's empty style alone", () => {
    expect(slotPromptBand(excerpt)).toContain("if(r)return{};return __claudeSkin.props(");
  });
});

describe("the prompt input slots", () => {
  const { excerpt, legacy } = slots.slotPromptInput;

  it("take the inset off both wrap widths, and the mode icon's width off the result", () => {
    const out = input(excerpt);
    expect(out).toContain(
      'Ch=(LI?Math.max(Dte,pr-WI-__claudeSkin.value("prompt.inset",0,{fullscreen:!0})):pr-WU-__claudeSkin.value("prompt.inset",0,{fullscreen:!1}))-__csModeWidth(),Jf=',
    );
  });

  it("give the input row the slot's props, keyed by the wrap width's fullscreen flag", () => {
    expect(input(excerpt)).toContain('jme=r(g,{...__claudeSkin.props("prompt.row",{},{fullscreen:LI}),flexDirection:"row",width:"100%",children:[mm,Rp]})');
  });

  it("put the prefix inside the mode lead, and the helpers before the label component", () => {
    const out = input(excerpt);
    expect(out).toContain("EX=e(__VnModeLead,{input:Qt,children:e(COn,{mode:Qt,isLoading:Co,viewingAgentName:Ml,viewingAgentColor:Sc})})");
    expect(out).toContain('function __csModeIcon(__csMode,__csInput){return __claudeSkin.value("mode.icon","",{mode:__csMode,input:__csInput,symbol:Fyt(__csMode)})}');
    expect(out).toContain("function __VnModeLead(__csProps){let __csMode=Y(__csModeSel),__csIcon=__csModeIcon(__csMode,__csProps.input);");
    expect(out).toContain('r(g,{flexShrink:0,alignSelf:"stretch",noSelect:"from-left-edge",children:[r(n,{"aria-hidden":!0,color:__claudeSkin.value("mode.iconColor",UV(__csMode),{mode:__csMode,input:__csProps.input}),children:[__csIcon," "]}),__csProps.children]})');
    expect(out).toContain("return __csIcon?[...__csIcon].length+1:0}function yO(h){");
  });

  it("renders the icon when the host JSX factory is named s (2.1.337)", () => {
    const out = input(excerpt.replace('r(n,{"aria-hidden"', 's(n,{"aria-hidden"'));
    const helpers = out.slice(out.indexOf("function __csModeSel("), out.indexOf("function yO("));
    const result = runInNewContext(helpers + '__VnModeLead({children:"prompt"})', {
      Y: () => "default",
      __claudeSkin: { value: () => "??" },
      Fyt: () => "",
      UV: () => "blue",
      g: "Box",
      n: "Text",
      s: (_type: string, props: { children: unknown }) => props.children,
    });
    expect(result).toEqual([["??", " "], "prompt"]);
  });

  it("with the legacy choices filled in, is the legacy patches", () => {
    const out = input(excerpt)
      .replace('__claudeSkin.value("prompt.inset",0,{fullscreen:!0})', "1")
      .replace('__claudeSkin.value("prompt.inset",0,{fullscreen:!1})', "2")
      .replace('__claudeSkin.props("prompt.row",{},{fullscreen:LI})', '(LI?{}:{backgroundColor:"userMessageBackground",paddingX:1})')
      .replace(/function __csModeSel[\s\S]*?return __csIcon\?\[\.\.\.__csIcon\]\.length\+1:0\}/, "")
      .replace("__csModeWidth()", "__pmWidth()")
      .replace("e(__VnModeLead,{input:Qt,children:e(COn,{mode:Qt,isLoading:Co,viewingAgentName:Ml,viewingAgentColor:Sc})})", "r(g,{flexShrink:0,children:[e(__PmIcon,{}),e(COn,{mode:Qt,isLoading:Co,viewingAgentName:Ml,viewingAgentColor:Sc})]})");
    const helpers = /\/\*mode-icon\*\/function __pmSel[\s\S]*?function __pmWidth\(\)\{[^}]*\}/;
    expect(out).toBe(unmark(legacy.replace(helpers, ""), "/*prompt-wrap*/", "/*prompt-row*/"));
  });

  it("finds the wrap width after tweakcc 4.5.0's task list fix wraps the viewport height in an arrow", () => {
    const wrapped = excerpt.replace(
      /(=[$\w]+\?Math\.max\([$\w]+,[$\w]+-[$\w]+\):[$\w]+-[$\w]+,[$\w]+=)([$\w]+\(\)\?Math\.max\()/,
      "$1((tlv,tlh,tlb)=>$2",
    );
    expect(wrapped).not.toBe(excerpt);
    const out = input(wrapped);
    expect(out).toContain('__claudeSkin.value("prompt.inset",0,{fullscreen:!0})');
    expect(out).toContain("e(__VnModeLead,{input:Qt,children:");
    expect(out).toContain('__claudeSkin.props("prompt.row",');
  });

  it("the mode icon needs slotPromptWrap's width", () => {
    expect(() => slotModeIcon(excerpt)).toThrow("wrap width not found");
  });

  it("the row reads its flag from either form of the wrap width", () => {
    const after = slotPromptRow(slotPromptWrap(excerpt) as string) as string;
    expect(after).toContain('__claudeSkin.props("prompt.row",{},{fullscreen:LI})');
  });
});

// Claude Code 2.1.335: the banner's branch, after fullscreen's and before the bands'.
const bannerExcerpt =
  'return Dc}if(iS&&!nb){let cw;if(Xr[563]!==Uo||Xr[564]!==Zo)cw=[Uo,Zo].filter(Boolean),Xr[563]=Uo,Xr[564]=Zo,Xr[565]=cw;else cw=Xr[565];' +
  'let gg=cw.join("  ");let wy=qv?ie(qv)+5:0;let sk=!Ks&&wy+ie(gg)+ie(iS.text)+5<=Or;' +
  'pm=e(g,{underFloat:"rule",children:e(nqt,{banner:iS,columns:Or,fastModeTag:uw,startLabel:qv})})';

describe("slotPromptBanner", () => {
  const excerpt = bannerExcerpt;

  it("gates the banner's branch", () => {
    const out = slotPromptBanner(excerpt) as string;
    expect(out).toBe(excerpt.replace("if(iS&&!nb){", 'if(iS&&!nb&&__claudeSkin.show("prompt.banner")){'));
    expect(slotPromptBanner(out)).toBe(out);
  });

  it("is skipped without a banner", () => {
    expect(slotPromptBanner(excerpt.replace("{banner:", "{other:"))).toBeNull();
  });
});

describe("slotPlaceholder", () => {
  const { excerpt, legacy } = slots.slotPlaceholder;

  it("routes the example through a value, and with an empty one is the legacy patch", () => {
    const out = slotPlaceholder(excerpt) as string;
    expect(out).toContain('return __claudeSkin.value("prompt.placeholder",`Try "${h[(o>>>8)%h.length]}"`)}');
    expect(out.replace(/return __claudeSkin\.value\("prompt\.placeholder",`[^`]*`\)/, 'return""')).toBe(unmark(legacy, "/*slim-placeholder*/"));
  });
});

describe("slotPlaceholder in 2.1.335", () => {
  const { excerpt } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/prompt.2.1.335.json", import.meta.url), "utf8")).slots.slotPlaceholder as Cut;

  it("routes the example, whose index is Math.abs(hash)>>>8, through a value", () => {
    const out = slotPlaceholder(excerpt) as string;
    expect(out).toContain('return __claudeSkin.value("prompt.placeholder",`Try "${m[(Math.abs(e)>>>8)%m.length]}"`)}');
    expect(slotPlaceholder(out)).toBe(out);
  });
});

// Cut from Claude Code 2.1.337's prompt prefix component.
const shellExcerpt =
  'F=p?e(_,{isLoading:a,isScreenReader:u,themeColor:i}):t==="bash"?e(o,{color:"bashBorder",dimColor:a,children:"!\\xA0"}):e(_,{isLoading:a,isScreenReader:u,themeColor:Vi()?m:void 0})';

describe("slotShellPrefix", () => {
  it("gates the shell mode's \"!\" before the input", () => {
    const out = slotShellPrefix(shellExcerpt) as string;
    expect(out).toContain('t==="bash"?(__claudeSkin.show("prompt.shellPrefix")?e(o,{color:"bashBorder",dimColor:a,children:"!\\xA0"}):null):e(_,');
    expect(slotShellPrefix(out)).toBe(out);
  });
});

describe("every prompt slot", () => {
  it("returns null elsewhere and its own result unchanged", () => {
    const all = { ...slots, slotPromptRow: slots.slotPromptInput, slotPromptWrap: slots.slotPromptInput, slotModeIcon: slots.slotPromptInput, slotPromptBanner: { excerpt: bannerExcerpt }, slotShellPrefix: { excerpt: shellExcerpt } };
    for (const f of patches) {
      expect(f("let a=1;\nexport{a};\n")).toBeNull();
      const src = f === slotModeIcon ? (slotPromptWrap(all.slotModeIcon.excerpt) as string) : (all[f.name as keyof typeof all] as Cut).excerpt;
      const out = f(src) as string;
      expect(out).not.toBe(src);
      expect(f(out)).toBe(out);
    }
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    expect(features.find((f) => f.name === "modeIcon")?.requires).toEqual(["promptBar"]);
  });
});
