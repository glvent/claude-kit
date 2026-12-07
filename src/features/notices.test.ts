import { describe, expect, it } from "vitest";
import { compactNotice, effortHint, imageRow, panelMarker, pasteHint, pastingHint, promptOverlay, sessionBanner } from "./notices.ts";

describe("the notices bundle features", () => {
  it("close the gates the legacy patches removed outright", () => {
    expect(effortHint().gate?.["notice.effort"]?.(true, undefined)).toBe(false);
    expect(panelMarker().gate?.["panel.marker"]?.(true, undefined)).toBe(false);
    expect(imageRow().gate?.["image.row"]?.(true, { imageId: 1, addMargin: true, startsUserTurn: false })).toBe(false);
    expect(promptOverlay().gate?.["prompt.overlay"]?.(true, undefined)).toBe(false);
    expect(pasteHint().gate?.["paste.hint"]?.(true, undefined)).toBe(false);
    expect(pastingHint().gate?.["paste.pending"]?.(true, undefined)).toBe(false);
    expect(sessionBanner().gate?.["session.banner"]?.(true, undefined)).toBe(false);
  });

  it("hide the token warning only while auto-compact is on", () => {
    const gate = compactNotice().gate?.["notice.compact"];
    expect(gate?.(true, { autoCompact: true })).toBe(false);
    expect(gate?.(true, { autoCompact: false })).toBe(true);
  });

  it("carry the binary features' names and need no host binding", () => {
    const all = [effortHint(), panelMarker(), imageRow(), compactNotice(), promptOverlay(), pasteHint(), pastingHint(), sessionBanner()];
    expect(all.map((f) => [f.name, Object.keys(f.gate ?? {}), f.host])).toEqual([
      ["effortHint", ["notice.effort"], []],
      ["panelMarker", ["panel.marker"], []],
      ["imageRow", ["image.row"], []],
      ["compactNotice", ["notice.compact"], []],
      ["promptOverlay", ["prompt.overlay"], []],
      ["pasteHint", ["paste.hint"], []],
      ["pastingHint", ["paste.pending"], []],
      ["sessionBanner", ["session.banner"], []],
    ]);
  });
});
