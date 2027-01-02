import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, slotTabsTarget } from "./tabs.ts";

// The agents view's attach loop, cut from Claude Code 2.1.332.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/tabs.json", import.meta.url), "utf8")) as {
  slots: Record<"slotTabsTarget", Cut>;
};
const { excerpt } = slots.slotTabsTarget;

const opened =
  'else{let __csTab=__claudeSkin.value("tabs.target",void 0,{msg:We.msg});' +
  "if(__csTab!==void 0){let __csJobs=await JU(void 0,b?.storageV5).catch(()=>null);if(__csJobs)qt.seedJobs(__csJobs);" +
  "let __csJob=qt.jobs?.find((j)=>j.id===__csTab);" +
  'if(__csJob)Kt={type:"open",job:__csJob},ge=!1,ze.setError(null);else ze.setError(We.msg)}' +
  'else if(We.msg)ze.setError(We.msg);c("fleet_view_open")}';
const skip = "if(Kt!==void 0){it();continue}";

describe("slotTabsTarget", () => {
  it("asks the slot after a detach, and queues the session it names", () => {
    const out = slotTabsTarget(excerpt) as string;
    expect(out).toContain(`${opened}Gi("detach",`);
  });

  it("skips the list redraw when an open is queued, as the native tab switch does", () => {
    const out = slotTabsTarget(excerpt) as string;
    expect(out).toContain(`AAa();${skip}let ft=!1;if(So&&!ge&&kt()){`);
  });

  it("changes nothing else", () => {
    const out = (slotTabsTarget(excerpt) as string).replace(opened, 'else{if(We.msg)ze.setError(We.msg);c("fleet_view_open")}').replace(skip, "");
    expect(out).toBe(excerpt);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotTabsTarget("var a=1;\nexport{a};\n")).toBeNull();
    const out = slotTabsTarget(excerpt) as string;
    expect(slotTabsTarget(out)).toBe(out);
  });

  it("throws when the loop is there and the detach branch is not", () => {
    const broken = excerpt.replace('ze.setError(We.msg);c("fleet_view_open")}', 'ze.setError(We.msg,1);c("fleet_view_open")}');
    expect(broken).not.toBe(excerpt);
    expect(() => slotTabsTarget(broken)).toThrow("tabs: agents view detach not found");
  });

  it("declares its one slot", () => {
    expect(features).toEqual([{ name: "tabs", patches: ["slotTabsTarget"], unique: true, slots: ["tabs.target"] }]);
  });
});

describe("slotTabsTarget on 2.1.335", () => {
  const next = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/session/tabs.2.1.335.json", import.meta.url), "utf8")) as {
    slots: Record<"slotTabsTarget", Cut>;
  };
  const ex = next.slots.slotTabsTarget.excerpt;

  it("asks the slot after a detach and skips the redraw, past the team-open branch", () => {
    const out = slotTabsTarget(ex) as string;
    expect(out).toContain('else{let __csTab=__claudeSkin.value("tabs.target",void 0,{msg:tt.msg});');
    expect(out).toContain('if(__csJob)At={type:"open",job:__csJob},Ee=!1,rt.setError(null);else rt.setError(tt.msg)');
    expect(out).toContain('Lpr();if(At!==void 0){Rt();continue}let Dt=!1;if(Tt)At={type:"team"}');
    expect(slotTabsTarget(out)).toBe(out);
  });
});
