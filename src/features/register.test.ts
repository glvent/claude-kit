import { describe, expect, it, vi } from "vitest";
import type { RuntimeApi } from "../runtime/api.ts";
import type { BundleFeature } from "./feature.ts";
import { registerFeatures } from "./register.ts";

const fn = () => true as never;
function setup(slots: string[], host: string[]) {
  const add = vi.fn();
  const log = vi.fn();
  const api: RuntimeApi = { abi: 1, slots, host, log, add };
  return { api, add, log };
}
const feature = (name: string, over: Partial<BundleFeature> = {}): BundleFeature => ({ name, host: [], ...over });

describe("registerFeatures", () => {
  it("registers every entry of every kind", () => {
    const t = setup(["a", "b", "c", "d"], ["Box"]);
    const f = feature("one", { host: ["Box"], fill: { a: fn }, props: { b: fn }, value: { c: fn }, gate: { d: fn } });
    registerFeatures(t.api, [f]);
    expect(t.add.mock.calls).toEqual([
      ["one", "fill", "a", fn],
      ["one", "props", "b", fn],
      ["one", "value", "c", fn],
      ["one", "gate", "d", fn],
    ]);
    expect(t.log).not.toHaveBeenCalled();
  });

  it("skips a feature whose slot is missing, with one log line", () => {
    const t = setup(["a"], []);
    registerFeatures(t.api, [feature("bad", { fill: { a: fn, x: fn }, gate: { y: fn } }), feature("ok", { fill: { a: fn } })]);
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log.mock.calls[0]?.[0]).toMatch(/bad.*x, y/);
    expect(t.add.mock.calls).toEqual([["ok", "fill", "a", fn]]);
  });

  it("skips a feature whose host binding is missing", () => {
    const t = setup(["a"], ["Box"]);
    registerFeatures(t.api, [feature("bad", { host: ["Box", "Text", "gitBranch"], fill: { a: fn } })]);
    expect(t.add).not.toHaveBeenCalled();
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log.mock.calls[0]?.[0]).toMatch(/bad.*Text, gitBranch/);
  });

  it("leaves out the second feature as a whole when a slot of a kind is taken", () => {
    const t = setup(["a", "b"], []);
    registerFeatures(t.api, [
      feature("first", { fill: { a: fn } }),
      feature("second", { fill: { a: fn }, props: { b: fn } }),
      feature("third", { props: { a: fn } }),
    ]);
    expect(t.add.mock.calls.map((c) => c[0] + ":" + c[1] + ":" + c[2])).toEqual(["first:fill:a", "third:props:a"]);
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log.mock.calls[0]?.[0]).toMatch(/second.*fill a/);
  });
});
