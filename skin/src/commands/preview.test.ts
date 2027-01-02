import { describe, expect, it } from "vitest";
import { findComponent, previewEntry } from "./preview.ts";

const repo = new URL("../..", import.meta.url).pathname;

describe("findComponent", () => {
  it("finds a component and its preview module", () => {
    expect(findComponent(repo, "Header")).toEqual({
      file: `${repo}src/components/session/Header.tsx`,
      preview: `${repo}src/components/session/Header.preview.tsx`,
    });
    expect(findComponent(repo, "Nope")).toBeNull();
  });
});

describe("previewEntry", () => {
  const base = { name: "X", file: "/r/X.tsx", theme: { text: "#ffffff" }, cols: 80, rows: 20, wait: 10, host: "/r/host.tsx" };

  it("uses the preview module when there is one", () => {
    const src = previewEntry({ ...base, preview: "/r/X.preview.tsx", props: {} });
    expect(src).toContain('import make from "/r/X.preview.tsx";');
    expect(src).toContain('Object.assign(theme, {"text":"#ffffff"});');
    expect(src).toContain("fake.columns = 80;");
  });

  it("passes --props to the component otherwise, with a stock that draws nothing", () => {
    const src = previewEntry({ ...base, preview: null, props: { text: "hi" } });
    expect(src).toContain('import { X as C } from "/r/X.tsx";');
    expect(src).toContain('jsx(C, { stock: () => null, ...{"text":"hi"} })');
  });
});
