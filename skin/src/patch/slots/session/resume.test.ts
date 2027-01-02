import { describe, expect, it } from "vitest";
import fs from "node:fs";
import {
  features,
  logicSearchFill,
  logicTreeStripes,
  patches,
  slotListStripes,
  slotResumeHints,
  slotResumeLabels,
  slotResumeLayout,
  slotResumeRows,
} from "./resume.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patches made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/resume.json", import.meta.url), "utf8")) as {
  slots: Record<"picker" | "search" | "list", Cut>;
};

const unmark = (s: string, ...marks: string[]): string => marks.reduce((t, m) => t.replaceAll(m, ""), s);
const picker = [slotResumeLabels, slotResumeRows, slotResumeLayout, slotResumeHints, logicTreeStripes];
const apply = (src: string, fns = patches): string => fns.reduce((s, f) => f(s) ?? s, src);

/** Each slot call as the legacy patches decided it, and claude-skin's names as legacy's. */
const legacyChoices = (out: string): string =>
  [
    [/__csI,__csA\)=>\{let __csP=__csI>0\?__csA\[__csI-1\]/g, "__i,__a)=>{let __p=__i>0?__a[__i-1]"],
    [/__csP/g, "__p"],
    [/__csRsTerm/g, "__rsTerminal"],
    // Labels and metadata.
    [/\(\(l\)=>__claudeSkin\.value\("resume\.meta",rjo\(l\),\{log:l\}\)\)\(/g, "__rsMeta("],
    [/__claudeSkin\.value\("resume\.project",(a\.projectPath)\)/g, '$1.split("/").pop()'],
    [/__claudeSkin\.value\("resume\.forks",`[^`]*`,\{count:(\w+)\}\)/g, "` +${$1}`"],
    [/__claudeSkin\.value\("resume\.artifacts",`[^`]*`,\{icon:(\w+),count:(\w+)\.artifactCount\}\)/g, "` ${$1}${$2.artifactCount}`"],
    [
      /\.\.\.__claudeSkin\.props\("resume\.row",\{label:[^]*?dimDescription:!0\},\{title:(\(__n\)=>on\((\w+),[^)]*\)),meta:(\w+),snippet:(\w+),width:(\w+),kind:(void 0|\{[^}]*\}),repeat:!!([\w[\]]+)&&[^,]*,text:\{[^}]*\}\}\)/g,
      "stripe:!0,label:__rsRow($1,$4??$3,$5,$6,$2,$7)",
    ],
    // Layout.
    [/__claudeSkin\.value\("resume\.rowHeight",[^)]*\)/g, "1"],
    [/__claudeSkin\.value\("resume\.layout","expanded"\)/g, '"compact"'],
    [/__claudeSkin\.value\("resume\.width",(\w+)-2\*\w+,\{columns:\1\}\)/g, "$1"],
    [/__claudeSkin\.value\("resume\.rowWidth",Math\.max\(30,(\w+)-4\),\{width:\1\}\)/g, "Math.max(1,$1-2)"],
    [/\.\.\.__claudeSkin\.props\("resume\.dialog",\{color:"permission"\}\),/g, 'color:"permission",insetX:0,'],
    [/__claudeSkin\.value\("resume\.columns",\w+\.columns,\{terminal:__rsTerminal\.columns\}\)/g, "__rsTerminal.columns"],
    [/\.\.\.__claudeSkin\.props\("resume\.frame",\{\},\{columns:(\w+)\.columns,terminal:__rsTerminal\.columns\}\),/g, "marginX:($1.columns-__rsTerminal.columns)/2,"],
    // Legacy passed `filled` as a flag; the bundle passes the bar's props.
    [/filled:__claudeSkin\.value\("resume\.search",void 0\)/g, "filled:!0"],
    // Hints. Legacy rewrote the shared Ctrl format in place.
    [/var br=\{format:\{modCase:"title",charCase:"upper"\}\}/g, 'var br={format:{style:"compact",charCase:"upper"},terse:!0}'],
    [/__claudeSkin\.value\("resume\.keyFormat",\w+\(!1\)\)/g, '{format:{style:"compact"},terse:!0}'],
    [/__claudeSkin\.value\("resume\.ctrlFormat",(\w+)\)/g, "$1"],
    [/__claudeSkin\.value\("resume\.label",(\w+)\?"only show current (\w+)":"show all (\w+)"\)/g, (_: string, c: string, one: string, all: string) =>
      `${c}?"this ${one === "worktree" ? "tree" : one}":"all ${all === "projects" ? "repos" : all === "worktrees" ? "trees" : all}"`],
    [/\.\.\.__claudeSkin\.props\("resume\.closeHint",\{\}\),/g, "terse:!0,"],
    [/italic:__claudeSkin\.show\("resume\.italic"\),/g, ""],
    [/!\w+&&__claudeSkin\.show\("resume\.typeHint"\)&&"Type to search",/g, ""],
    [/,\.\.\.__claudeSkin\.props\("resume\.enterHint",\{\}\)\}/g, ',format:{style:"compact"},terse:!0}'],
    [
      /\.\.\.__claudeSkin\.props\("resume\.hintRow",\{\}\),/g,
      'borderStyle:"single",borderTop:!0,borderBottom:!1,borderLeft:!1,borderRight:!1,borderDimColor:!0,',
    ],
    [/__claudeSkin\.value\("resume\.hintRows",([^)]*\)\+\(\w+\?1:0\))\)/g, "$1+1"],
  ].reduce((s, [re, to]) => s.replace(re as RegExp, to as never), out);

/** Legacy's output with its markers and its row helpers taken out. */
const legacyBare = (legacy: string): string =>
  unmark(legacy, "/*resume-rows*/", "/*resume-hints*/", "/*resume-stripes*/", "/*resume-rule*/", "/*tree-stripes*/").replace(
    /function __rsAgo\([^]*?(?=function Fro\()/,
    "",
  );

describe("the picker slots", () => {
  const { excerpt, legacy } = slots.picker;
  const out = apply(excerpt, picker);

  it("with the legacy choices are the legacy patches", () => {
    expect(legacyChoices(out)).toBe(legacyBare(legacy));
  });

  it("hand each row builder its title, metadata, snippet and the row above", () => {
    expect(out).toContain(
      '...__claudeSkin.props("resume.row",{label:on(F,et,{isChild:!0}),description:Mn?`${kn}\n      ${Mn}`:kn,dimDescription:!0},' +
        "{title:(__n)=>on(F,et-__n,{isChild:!0}),meta:kn,snippet:Mn,width:et,kind:{isChild:!0},repeat:!!w[Uo]&&ybe(w[Uo])===ybe(F),text:{width:oe,truncate:Ct,dim:Re.dim}})",
    );
    expect(out.split('__claudeSkin.props("resume.row",').length - 1).toBe(3);
  });

  it("read the terminal once, before the modal's size", () => {
    expect(out).toContain("__csRsTerm=Ge(),ge=ps(__csRsTerm),");
  });
});

// 2.1.335: the Pane has no color prop and the hint rows are not italic.
describe("the picker slots in 2.1.335", () => {
  const { slots: slots335 } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/resume.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"picker", { module: string; excerpt: string }>;
  };
  const out = apply(slots335.picker.excerpt, picker);

  it("patch the dialog's Pane", () => {
    expect(out).toContain('I=r(hS,{...__claudeSkin.props("resume.dialog",{color:"permission"}),children:[h,u]}),m[3]=u,m[4]=h,');
  });

  it("patch the layout, the hints and the rows", () => {
    for (const slot of features.flatMap((f) => f.slots ?? []).filter((s) => !["resume.italic", "list.stripe", "modelPicker.options"].includes(s)))
      expect(out).toContain(`("${slot}"`);
    expect(out.split('__claudeSkin.props("resume.row",').length - 1).toBe(3);
  });

  it("leave the hints, which are not italic, as they are", () => {
    expect(out).not.toContain("resume.italic");
  });

  it("are done once", () => {
    expect(apply(out, picker)).toBe(out);
  });
});

describe("logicSearchFill", () => {
  const { excerpt, legacy } = slots.search;

  it("with the bar's props is the legacy patch", () => {
    const out = logicSearchFill(excerpt) as string;
    const asLegacy = out
      .replace("filled:__csF,", "filled:__rsF,")
      .replace("=!!__csF||(", "=__rsF||(")
      .replace("__csF?__csF.paddingX??0:0", "__rsF?1:0")
      .replace("__csF?__csF.paddingY??0:", "__rsF?1:")
      .replaceAll("paddingY:Ee,...__csF,", 'paddingY:__rsF?1:Ee,...(__rsF?{backgroundColor:"userMessageBackground",paddingX:1}:{}),');
    expect(asLegacy).toBe(unmark(legacy, "/*search-fill*/"));
  });
});

describe("slotListStripes", () => {
  const { excerpt, legacy } = slots.list;

  it("with the stripe color on even rows is the legacy patch", () => {
    const out = slotListStripes(excerpt) as string;
    const asLegacy = out.replace(/__claudeSkin\.value\("list\.stripe",void 0,\{index:(\w+),modelPickerFocus:\w+\.__csModelPickerFocus\}\)/, '$1%2===0?"composerSidebarBackground":void 0');
    expect(asLegacy).toBe(unmark(legacy, "/*stripe-rows*/"));
  });
});

describe("the resume patches", () => {
  const all = { picker: slots.picker.excerpt, search: slots.search.excerpt, list: slots.list.excerpt };

  it("return null elsewhere and their own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\nexport{a};\n")).toBeNull();
    for (const src of Object.values(all)) {
      const once = apply(src);
      expect(apply(once)).toBe(once);
    }
  });

  it("each touch only their own module", () => {
    expect(logicSearchFill(all.picker)).toBeNull();
    expect(slotListStripes(all.search)).toBeNull();
    expect(slotResumeHints(all.list)).toBeNull();
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    const out = Object.values(all).map((s) => apply(s)).join("\n");
    // The model picker is in a module these excerpts do not cover.
    for (const slot of features.flatMap((f) => f.slots).filter((s) => s !== "modelPicker.options")) expect(out).toContain(`("${slot}"`);
  });
});
