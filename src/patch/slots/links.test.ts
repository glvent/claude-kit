import { describe, expect, it } from "vitest";
import { features, patches, slotLinkOpener } from "./links.ts";

// The mouse handler's host, built in the Ink constructor of Claude Code 2.1.337.
const excerpt =
  "class Ri{constructor(h){this.mouse=new Wh(this.overlays,this.pointer,{openHyperlink:(H)=>this.openHyperlink(H),panelOpenerFor:(H)=>this.panelOpenerFor?.(H),dispatchPasteEvent:(H)=>this.dispatchPasteEvent(H)}),this.focusManager=new $Ir((H,U)=>Ix.dispatchDiscrete(H,U))}}\nexport{Ri};\n";

describe("slotLinkOpener", () => {
  const out = slotLinkOpener(excerpt) as string;

  it("passes the host's opener for a URL through the slot", () => {
    expect(out).toContain('panelOpenerFor:(H)=>__claudeSkin.value("link.opener",this.panelOpenerFor?.(H),{url:H}),dispatchPasteEvent:');
    expect(out.replace('__claudeSkin.value("link.opener",this.panelOpenerFor?.(H),{url:H})', "this.panelOpenerFor?.(H)")).toBe(excerpt);
  });

  it("gives the bundle's opener to the mouse handler", () => {
    const calls: unknown[] = [];
    const opener = () => {};
    class Wh {
      host: { panelOpenerFor(url: string): unknown };
      constructor(_overlays: unknown, _pointer: unknown, host: { panelOpenerFor(url: string): unknown }) {
        this.host = host;
      }
    }
    const Ri = new Function("Wh", "$Ir", "Ix", "__claudeSkin", `${out.replace("\nexport{Ri};\n", "")};return Ri`)(Wh, class {}, {}, {
      value: (_name: string, stock: unknown, ctx: { url: string }) => (calls.push([stock, ctx]), ctx.url === "x://a" ? opener : stock),
    });
    const ink = new Ri();
    expect(ink.mouse.host.panelOpenerFor("x://a")).toBe(opener);
    expect(ink.mouse.host.panelOpenerFor("https://b")).toBeUndefined();
    expect(calls).toEqual([
      [undefined, { url: "x://a" }],
      [undefined, { url: "https://b" }],
    ]);
  });

  it("leaves other modules and its own result alone", () => {
    expect(slotLinkOpener("var a=1;\nexport{a};\n")).toBeNull();
    expect(slotLinkOpener(out)).toBe(out);
  });

  it("is registered as the linkOpener feature", () => {
    expect(patches).toEqual([slotLinkOpener]);
    expect(features).toEqual([{ name: "linkOpener", patches: ["slotLinkOpener"], unique: true, slots: ["link.opener"] }]);
  });
});
