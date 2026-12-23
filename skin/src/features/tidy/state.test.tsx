import { render } from "ink-testing-library";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { Text } from "@host";
import { cell, family } from "./state.ts";

describe("family", () => {
  it("gives the initial value until a key is set", () => {
    const f = family(false);
    f.set("a", (v) => !v);
    expect(f.get("a")).toBe(true);
    expect(f.get("b")).toBe(false);
    f.reset();
    expect(f.get("a")).toBe(false);
  });

  it("redraws a reader when its value changes", async () => {
    const c = cell(0);
    const Show = () => <Text>{`n=${c.use()}`}</Text>;
    const r = render(<Show />);
    expect(r.lastFrame()).toBe("n=0");
    await act(async () => c.set((n) => n + 1));
    expect(r.lastFrame()).toBe("n=1");
  });
});
