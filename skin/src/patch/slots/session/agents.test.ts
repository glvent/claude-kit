import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, slotAgentHover, slotAgentIcons, slotAgentRows, slotAgentSummary } from "./agents.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with what the
// legacy patch made of the same text.
type Cut = { module: string; excerpt: string; legacy: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/agents.json", import.meta.url), "utf8")) as {
  slots: Record<"slotAgentIcons" | "slotAgentSummary", Cut>;
};

describe("slotAgentIcons", () => {
  const { excerpt, legacy } = slots.slotAgentIcons;

  it("routes both icons through a value, keeping the spinner frames as stock", () => {
    const out = slotAgentIcons(excerpt) as string;
    expect(out).toContain(
      'function Fb(){return __claudeSkin.value("agent.icon",oao()[4],{kind:"done"})}' +
        'function Lb(){return __claudeSkin.value("agent.icon",oao()[1],{kind:"unread"})}',
    );
  });

  it("with the legacy glyphs as values, is the legacy patch", () => {
    const out = (slotAgentIcons(excerpt) as string)
      .replace('return __claudeSkin.value("agent.icon",oao()[4],{kind:"done"})', 'return"\\u273B"')
      .replace('return __claudeSkin.value("agent.icon",oao()[1],{kind:"unread"})', 'return"\\u2722"');
    expect(out).toBe(legacy.replace("/*agent-icons*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotAgentIcons("function Fb(){return oao()[4]}\nexport{Fb};\n")).toBeNull();
    const out = slotAgentIcons(excerpt) as string;
    expect(slotAgentIcons(out)).toBe(out);
  });
});

describe("slotAgentIcons on 2.1.335", () => {
  const { slots: next } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/agents.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"slotAgentIcons", { module: string; excerpt: string }>;
  };
  const { excerpt } = next.slotAgentIcons;

  it("routes both icons, which read the spinner frame through a helper, through a value", () => {
    const out = slotAgentIcons(excerpt) as string;
    expect(out).toContain(
      'function Bb(){return __claudeSkin.value("agent.icon",M(THo(),4),{kind:"done"})}' +
        'function Hb(){return __claudeSkin.value("agent.icon",M(THo(),1),{kind:"unread"})}',
    );
    expect(slotAgentIcons(out)).toBe(out);
  });
});

describe("slotAgentSummary", () => {
  const { excerpt, legacy } = slots.slotAgentSummary;
  const head = '__claudeSkin.value("agent.summary",';

  it("routes the tag-stripped text through a value before the whitespace collapse", () => {
    const out = slotAgentSummary(excerpt) as string;
    expect(out).toContain(`function cn(h){return ${head}Xc(ed(h)).replace(/<\\/?[\\w-]+>/g," ")).replace(AX,"")`);
  });

  it("with the legacy strip as the value, is the legacy patch", () => {
    const out = (slotAgentSummary(excerpt) as string).replace(
      `${head}Xc(ed(h)).replace(/<\\/?[\\w-]+>/g," "))`,
      'Xc(ed(h)).replace(/<\\/?[\\w-]+>/g," ").replace(/\\*\\*|`/g,"")',
    );
    expect(out).toBe(legacy.replace("/*plain-summary*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotAgentSummary('function cn(h){return h.replace(/x/g," ")}\nexport{cn};\n')).toBeNull();
    const out = slotAgentSummary(excerpt) as string;
    expect(slotAgentSummary(out)).toBe(out);
  });
});

describe("the agents features", () => {
  it("keep the legacy names, one module per patch, and need no host binding", () => {
    expect(features).toEqual([
      { name: "agentIcons", patches: ["slotAgentIcons"], unique: true, slots: ["agent.icon"] },
      { name: "agentSummary", patches: ["slotAgentSummary"], unique: true, slots: ["agent.summary"] },
      { name: "agentRowHover", patches: ["slotAgentHover", "slotAgentRows"], slots: ["agent.hover"] },
    ]);
  });
});

describe("slotAgentHover and slotAgentRows on 2.1.335", () => {
  const ch =
    'function Ch(c){let k=E(47),{isFocused:t,isSelected:i,children:s,description:a,styled:l,onClick:w,hoverStyle:x,onHoverChange:H}=c,C=1;' +
    'const le=d&&p==="tint"?BA:void 0,ie=M?w:void 0;Fe=r(g,{ref:te,flexDirection:"column",backgroundColor:le,onClick:ie,onMouseEnter:A,onMouseLeave:B,children:[V,j]})}';
  const rows = 'r(n,{children:[De," main"]});Mt=e(Ch,{isFocused:je,styled:!1,onClick:_e,children:At});nn=e(Ch,{isFocused:Gn,styled:!1,onClick:Mt,children:Rn})';

  it("routes the tint and the box props through slots, marking the agent rows", () => {
    const out = slotAgentHover(ch) as string;
    expect(out).toContain("hoverStyle:x,onHoverChange:H,agentRow:__skinRow}=c");
    expect(out).toContain('?__claudeSkin.value("agent.hover",BA,{row:__skinRow===!0}):void 0');
    expect(out).toContain('flexDirection:"column",backgroundColor:le,...__claudeSkin.props("agent.hover",{},{row:__skinRow===!0}),onClick:ie');
  });

  it("marks every row of the list and nothing in other modules", () => {
    const out = slotAgentRows(rows) as string;
    expect(out.match(/\{agentRow:!0,isFocused:/g)).toHaveLength(2);
    expect(slotAgentRows(out)).toBe(out);
    expect(slotAgentRows(rows.replace('," main"]', '," x"]'))).toBeNull();
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotAgentHover("function Ch(){}")).toBeNull();
    const out = slotAgentHover(ch) as string;
    expect(slotAgentHover(out)).toBe(out);
  });
});
