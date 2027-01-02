import { describe, expect, it } from "vitest";
import fs from "node:fs";
import {
  features,
  logicCompactPercent,
  slotCompactNotice,
  slotEffortHint,
  slotImageRow,
  slotPanelMarker,
  slotPasteHelp,
  slotPasteHint,
  slotPastingHint,
  slotPromptOverlay,
  slotSessionBanner,
} from "./notices.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patch made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/notices.json", import.meta.url), "utf8")) as {
  slots: Record<
    | "slotEffortHint"
    | "slotPanelMarker"
    | "slotImageRow"
    | "slotCompactNotice"
    | "logicCompactPercent"
    | "slotPromptOverlay"
    | "slotPasteHint"
    | "slotPasteHelp"
    | "slotSessionBanner",
    Cut
  >;
};

describe("slotEffortHint", () => {
  const { excerpt, legacy } = slots.slotEffortHint;
  const gate = '__claudeSkin.show("notice.effort")&&';

  it("gates both posts of the effort notification", () => {
    const out = slotEffortHint(excerpt) as string;
    expect(out).toContain(`else if(gf&&WI)Xd(Tm),${gate}ql({key:Tm,kind:"feedback",text:WI,priority:"high",timeoutMs:1e4})},`);
    expect(out).toContain(`return}Xd(Tm),${gate}ql({key:Tm,kind:"feedback",text:WI??nw,priority:"high",timeoutMs:1e4})},`);
    expect(out.replaceAll(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, does what the legacy patch did: no post, the old notification still cleared", () => {
    const out = slotEffortHint(excerpt) as string;
    const closed = out.replace(/__claudeSkin\.show\("notice\.effort"\)&&[$\w]+\(\{key:Tm,[^}]*\}\)/g, "void 0");
    expect(closed).toBe(legacy);
  });

  it("only gates the notification keyed by the effort key", () => {
    const other = excerpt.replace('ql({key:Tm,kind:"feedback",text:WI,', 'ql({key:Zz,kind:"feedback",text:WI,');
    expect(slotEffortHint(other)).not.toContain(`${gate}ql({key:Zz,`);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotEffortHint('var a=b({key:Tm,kind:"feedback",text:WI,priority:"high",timeoutMs:1e4});\nexport{a};\n')).toBeNull();
    const out = slotEffortHint(excerpt) as string;
    expect(slotEffortHint(out)).toBe(out);
  });

  it("fails when the key is there but no post of it is", () => {
    expect(() => slotEffortHint('var Tm="effort-level";\nexport{Tm};\n')).toThrow("effort hint: notification not found");
  });
});

describe("slotPanelMarker", () => {
  const { excerpt, legacy } = slots.slotPanelMarker;
  const gate = '__claudeSkin.show("panel.marker")&&';

  it("gates the collapsed panel's marker row, keeping the open panel as the other branch", () => {
    const out = slotPanelMarker(excerpt) as string;
    expect(out).toContain(`children:[Gr?${gate}e(v4,{shortcut:hs,onExpand:()=>pr(!1)}):e(g,{ref:_t,`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, draws nothing where the legacy patch drew null", () => {
    const out = slotPanelMarker(excerpt) as string;
    expect(out.replace(`${gate}e(v4,{shortcut:hs,onExpand:()=>pr(!1)})`, "null")).toBe(legacy.replace("/*hide-panel-marker*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotPanelMarker("var a=b?c(d,{onExpand:()=>f(!1)}):g;\nexport{a};\n")).toBeNull();
    const out = slotPanelMarker(excerpt) as string;
    expect(slotPanelMarker(out)).toBe(out);
  });

  it("fails when the marker cannot be told", () => {
    expect(() => slotPanelMarker(excerpt + excerpt)).toThrow("panel marker: 2 matches in one module");
  });
});

describe("slotImageRow", () => {
  const { excerpt, legacy } = slots.slotImageRow;
  const gate = 'if(!__claudeSkin.show("image.row",d))return null;';

  it("returns before the first hook when the gate is closed, passing the props as ctx", () => {
    const out = slotImageRow(excerpt) as string;
    expect(out).toContain(`function Br(d){${gate}let v=k(15),{imageId:a,addMargin:m,startsUserTurn:c}=d,`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, is the legacy patch's early return", () => {
    const out = slotImageRow(excerpt) as string;
    expect(out.replace(gate, "return null;")).toBe(legacy.replace("/*hide-image-row*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotImageRow("function Br(d){let{imageId:a,addMargin:m,startsUserTurn:c}=d;}\nexport{Br};\n")).toBeNull();
    // The props come from another object than the argument.
    expect(slotImageRow(excerpt.replace("startsUserTurn:c}=d,", "startsUserTurn:c}=q,"))).toBeNull();
    const out = slotImageRow(excerpt) as string;
    expect(slotImageRow(out)).toBe(out);
  });

  it("fails when the row component cannot be told", () => {
    expect(() => slotImageRow(excerpt + excerpt)).toThrow("image row: 2 matches in one module");
  });
});

describe("slotCompactNotice", () => {
  const { excerpt, legacy } = slots.slotCompactNotice;
  const gate = '&&__claudeSkin.show("notice.compact",{autoCompact:_m()})';

  it("adds the gate to the notice's condition, with the auto-compact setting as ctx", () => {
    const out = slotCompactNotice(excerpt) as string;
    expect(out).toContain(`ns=()=>{if(Co&&!Eo&&!Ro${gate})Do({key:"token-warning",jsx:`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with a gate that is `!autoCompact`, is the legacy condition", () => {
    const out = slotCompactNotice(excerpt) as string;
    expect(out.replace(gate, "&&!_m()")).toBe(legacy.replace("/*hide-compact-notice*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotCompactNotice('var a=()=>{b({key:"token-warning"})};\nexport{a};\n')).toBeNull();
    const out = slotCompactNotice(excerpt) as string;
    expect(slotCompactNotice(out)).toBe(out);
  });

  it("fails when the notice is there but the auto-compact check is not", () => {
    const bare = excerpt.slice(excerpt.indexOf("\n") + 1);
    expect(() => slotCompactNotice(bare)).toThrow("compact notice: auto-compact check not found");
    expect(() => slotCompactNotice(excerpt + bare)).toThrow("compact notice: 2 matches in one module");
  });
});

describe("logicCompactPercent", () => {
  const { excerpt, legacy } = slots.logicCompactPercent;

  it("writes the same status line field as the legacy patch", () => {
    expect(logicCompactPercent(excerpt)).toBe(legacy.replace("/*compact-percent*/", ""));
  });

  it("puts the field before context_window, from the status scope's usage, messages and model", () => {
    expect(logicCompactPercent(excerpt)).toContain(
      "total_lines_removed:Uje()},...(()=>{let m=wd(ot),w=IUn();if(!ht||!_m()||!yOe(m,w))return{};let t=ak(m,w);" +
        "return{auto_compact_left_percentage:Math.max(0,Math.round((t-PSo(y))/t*100))}})(),context_window:wyt(ht,Ht),",
    );
  });

  it("yields the percentage the notice shows, and nothing when auto-compact is off or the window is automatic", () => {
    const field = (logicCompactPercent(excerpt) as string).match(/\.\.\.(\(\(\)=>\{let m=.*?\}\}\)\(\))/)?.[1] as string;
    const run = (env: Record<string, unknown>) => new Function(...Object.keys(env), `return ${field}`)(...Object.values(env));
    const env = {
      wd: (model: string) => ({ model }),
      IUn: () => ({ default: void 0, byModel: {} }),
      yOe: () => true,
      ak: () => 160_000,
      PSo: () => 40_000,
      _m: () => true,
      ht: { used: 1 },
      y: [],
      ot: "opus",
    };
    expect(run(env)).toEqual({ auto_compact_left_percentage: 75 });
    expect(run({ ...env, PSo: () => 200_000 })).toEqual({ auto_compact_left_percentage: 0 });
    expect(run({ ...env, _m: () => false })).toEqual({});
    expect(run({ ...env, yOe: () => false })).toEqual({});
    expect(run({ ...env, ht: null })).toEqual({});
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(logicCompactPercent("var a={context_window:1};\nexport{a};\n")).toBeNull();
    const out = logicCompactPercent(excerpt) as string;
    expect(logicCompactPercent(out)).toBe(out);
  });

  it("fails when the output matches but a helper does not", () => {
    expect(() => logicCompactPercent(excerpt.replace("function IUn(){", "function IUn(q){"))).toThrow("compact percent: windows not found");
    expect(() => logicCompactPercent(excerpt.replace(",Nt=Boe()?void 0:Ge??I2(e.id)", ""))).toThrow(
      "compact percent: status JSON scope not found",
    );
    const tail = excerpt.slice(excerpt.lastIndexOf("_added:"));
    expect(() => logicCompactPercent(excerpt + tail)).toThrow("compact percent: 2 matches in one module");
  });
});

describe("slotPromptOverlay in 2.1.335", () => {
  const { excerpt } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/prompt/notices.2.1.335.json", import.meta.url), "utf8")).slots.slotPromptOverlay as Cut;
  const gate = '__claudeSkin.show("prompt.overlay")&&';

  it("gates the overlay's element, whose margin and height are computed", () => {
    const out = slotPromptOverlay(excerpt) as string;
    expect(out).toContain(`jfe=${gate}Je?e(eee,{marginTop:mg===0?-2:-mg,height:!dI&&!Eu?Math.max(1,mg):0,`);
    expect(out.replace(gate, "")).toBe(excerpt);
    expect(slotPromptOverlay(out)).toBe(out);
  });
});

describe("slotPromptOverlay", () => {
  const { excerpt, legacy } = slots.slotPromptOverlay;
  const gate = '__claudeSkin.show("prompt.overlay")&&';

  it("gates the overlay's element where the prompt column assigns it", () => {
    const out = slotPromptOverlay(excerpt) as string;
    expect(out).toContain(`ofe=${gate}ze?e(pee,{marginTop:si?-2:-1,`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, is the legacy patch's `!1&&`", () => {
    const out = slotPromptOverlay(excerpt) as string;
    expect(out.replace(gate, "!1&&")).toBe(legacy.replace("/*hide-prompt-overlay*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotPromptOverlay("var a=b?c(d,{marginTop:-1,children:f});\nexport{a};\n")).toBeNull();
    const out = slotPromptOverlay(excerpt) as string;
    expect(slotPromptOverlay(out)).toBe(out);
  });

  it("fails when the overlay cannot be told", () => {
    expect(() => slotPromptOverlay(excerpt + excerpt)).toThrow("prompt overlay: 2 matches in one module");
  });
});

describe("slotPasteHint", () => {
  const { excerpt, legacy } = slots.slotPasteHint;
  const gate = '__claudeSkin.show("paste.hint")&&';

  it("gates the footer row and the notice picker", () => {
    const out = slotPasteHint(excerpt) as string;
    expect(out).toContain(`if(${gate}h.showExpandPaste)return EP("expand-paste",`);
    expect(out).toContain(`if(${gate}!on&&zt&&!Xt){let ks;`);
    expect(out.replaceAll(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, is the legacy patch's `!1&&` at both sites", () => {
    const out = slotPasteHint(excerpt) as string;
    expect(out.replaceAll(gate, "!1&&")).toBe(legacy.replaceAll("/*hide-paste-hint*/", ""));
  });

  it("returns null elsewhere and its own result unchanged, and leaves the help row to slotPasteHelp", () => {
    expect(slotPasteHint('var a=b&&"paste again to expand";\nexport{a};\n')).toBeNull();
    const out = slotPasteHint(excerpt) as string;
    expect(slotPasteHint(out)).toBe(out);
    expect(slotPasteHelp(out)).toBeNull();
  });

  it("fails when a site is there twice or missing", () => {
    const picker = excerpt.slice(0, excerpt.indexOf("\n") + 1);
    expect(() => slotPasteHint(picker)).toThrow("paste hint: 0 matches for the footer row");
    expect(() => slotPasteHint(excerpt + picker)).toThrow("paste hint: 2 matches for the picker");
  });
});

describe("slotPasteHelp", () => {
  const { excerpt, legacy } = slots.slotPasteHelp;
  const gate = '__claudeSkin.show("paste.hint")&&';

  it("gates the help row's hint, the last operand of its condition", () => {
    const out = slotPasteHelp(excerpt) as string;
    expect(out).toContain(`Fe!==null&&de!==""&&K>=90+$e&&${gate}"paste again to expand",`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, draws nothing where the legacy patch put null", () => {
    const out = slotPasteHelp(excerpt) as string;
    expect(out.replace(`${gate}"paste again to expand"`, "null")).toBe(legacy.replace("/*hide-paste-hint*/", ""));
  });

  it("returns null elsewhere and its own result unchanged, and leaves the footer to slotPasteHint", () => {
    expect(slotPasteHelp('var a={children:"paste again to expand"};\nexport{a};\n')).toBeNull();
    const out = slotPasteHelp(excerpt) as string;
    expect(slotPasteHelp(out)).toBe(out);
    expect(slotPasteHint(out)).toBeNull();
  });
});

describe("slotSessionBanner", () => {
  const { excerpt, legacy } = slots.slotSessionBanner;
  const gate = '!__claudeSkin.show("session.banner")||';

  it("hides the session title unless the gate opens, keeping the caller's own choice", () => {
    const out = slotSessionBanner(excerpt) as string;
    expect(out).toContain(`agent:a,hideSessionTitle:${gate}o?.hideSessionTitle}))}`);
    expect(out.replace(gate, "")).toBe(excerpt);
  });

  it("with the gate closed, is the legacy patch's `!0`", () => {
    const out = slotSessionBanner(excerpt) as string;
    expect(out.replace(`${gate}o?.hideSessionTitle`, "!0")).toBe(legacy.replace("/*no-session-banner*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    // The destructuring in the title function, not the hook's call.
    expect(slotSessionBanner("function js({agent:a,hideSessionTitle:u}){}\nexport{js};\n")).toBeNull();
    const out = slotSessionBanner(excerpt) as string;
    expect(slotSessionBanner(out)).toBe(out);
  });
});

describe("slotPastingHint", () => {
  // Cut from Claude Code 2.1.34x: the notice picker, then the footer row.
  const excerpt =
    'if(h.isPasting)return OA("pasting","Pasting\\u2026");if(h.voice!==null)return OA("voice",Uio[h.voice]);\n' +
    'if(!rs&&so){let Ar;if(cn[28]===R)Ar=e(o,{dimColor:!0,children:"Pasting\\u2026"},"pasting-message"),cn[28]=Ar;else Ar=cn[28];return Ar}\n';
  const gate = '__claudeSkin.show("paste.pending")&&';

  it("gates the footer row and the notice picker", () => {
    const out = slotPastingHint(excerpt) as string;
    expect(out).toContain(`if(${gate}h.isPasting)return OA("pasting",`);
    expect(out).toContain(`if(${gate}!rs&&so){let Ar;`);
    expect(out.replaceAll(gate, "")).toBe(excerpt);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotPastingHint('var a={isPasting:!0};\nexport{a};\n')).toBeNull();
    const out = slotPastingHint(excerpt) as string;
    expect(slotPastingHint(out)).toBe(out);
  });

  it("fails when a site is there twice or missing", () => {
    const picker = excerpt.slice(0, excerpt.indexOf("\n") + 1);
    expect(() => slotPastingHint(picker)).toThrow("pasting hint: 0 matches for the footer row");
    expect(() => slotPastingHint(excerpt + picker)).toThrow("pasting hint: 2 matches for the picker");
  });
});

describe("the notices features", () => {
  it("keep the legacy names, one module per patch, and need no host binding", () => {
    expect(features).toEqual([
      { name: "effortHint", patches: ["slotEffortHint"], unique: true, slots: ["notice.effort"] },
      { name: "panelMarker", patches: ["slotPanelMarker"], unique: true, slots: ["panel.marker"] },
      { name: "imageRow", patches: ["slotImageRow"], unique: true, slots: ["image.row"] },
      { name: "compactNotice", patches: ["slotCompactNotice", "logicCompactPercent"], unique: true, slots: ["notice.compact"] },
      { name: "promptOverlay", patches: ["slotPromptOverlay"], unique: true, slots: ["prompt.overlay"] },
      { name: "pasteHint", patches: ["slotPasteHint", "slotPasteHelp"], unique: true, slots: ["paste.hint"] },
      { name: "pastingHint", patches: ["slotPastingHint"], unique: true, slots: ["paste.pending"] },
      { name: "sessionBanner", patches: ["slotSessionBanner"], unique: true, slots: ["session.banner"] },
    ]);
  });
});
