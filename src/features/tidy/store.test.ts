import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setStoreFile, storeGet, storeSet } from "./store.ts";

let file: string;
beforeEach(() => {
  file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "store-")), "store.json");
  setStoreFile(file);
});

describe("store", () => {
  it("reads nothing from a missing file", () => {
    expect(storeGet("a")).toBeUndefined();
  });

  it("keeps other keys when it sets one", () => {
    storeSet("a", true);
    storeSet("b", 2);
    expect(storeGet("a")).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ a: true, b: 2 });
  });

  it("reads a broken file as empty", () => {
    fs.writeFileSync(file, "{nope");
    expect(storeGet("a")).toBeUndefined();
    storeSet("a", false);
    expect(storeGet("a")).toBe(false);
  });
});
