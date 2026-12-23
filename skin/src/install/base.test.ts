import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { resolvePaths, type Paths } from "../paths.ts";

const roots: string[] = [];
afterEach(() => {
  for (const d of roots.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tempPaths(): Paths {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-test-"));
  roots.push(root);
  const tweakcc = path.join(root, "tweakcc");
  const home = path.join(tweakcc, "claude-skin");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(path.join(root, "repo/src/patch"), { recursive: true });
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  return {
    ...resolvePaths(),
    repo: path.join(root, "repo"),
    binary: path.join(root, "claude"),
    tweakcc,
    appliedJson: path.join(tweakcc, "applied.json"),
    legacyDir: path.join(tweakcc, "custom-patches"),
    home,
    baseBin: path.join(home, "base.bin"),
    nextBin: path.join(home, "next.bin"),
    stateJson: path.join(home, "state.json"),
    reportJson: path.join(home, "report.json"),
    lock: path.join(home, "apply.lock"),
    patchError: path.join(root, "state/patch-error"),
    tweakccDist: path.join(root, "dist"),
    legacyIndex: path.join(tweakcc, "custom-patches/index.mjs"),
  };
}

import { describe, expect, it } from "vitest";
import { adoptBase, chooseSource, fromTweakcc } from "./base.ts";
import { emptyState, stampOf } from "./state.ts";

describe("base", () => {
  it("adopts the installed binary as the base", async () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "binary-bytes");
    const stamp = await adoptBase(p);
    expect(fs.readFileSync(p.baseBin, "utf8")).toBe("binary-bytes");
    expect(stamp).toEqual(await stampOf(p.baseBin));
    expect(fs.readdirSync(p.home)).toEqual(["base.bin"]);
  });

  it("uses the base only when the install is one claude-skin wrote", async () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "patched");
    fs.writeFileSync(p.baseBin, "pristine");
    const state = {
      ...emptyState(),
      binary: p.binary,
      installed: await stampOf(p.binary),
      base: await stampOf(p.baseBin),
    };
    expect(await chooseSource(p, state)).toEqual({ source: p.baseBin, fresh: false });

    fs.writeFileSync(p.binary, "from tweakcc");
    expect(await chooseSource(p, state)).toEqual({ source: p.binary, fresh: true });
    expect(await chooseSource(p, emptyState())).toEqual({ source: p.binary, fresh: true });
  });

  it("is fresh when the base changed or the state is for another path", async () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "patched");
    fs.writeFileSync(p.baseBin, "pristine");
    const state = {
      ...emptyState(),
      binary: p.binary,
      installed: await stampOf(p.binary),
      base: await stampOf(p.baseBin),
    };
    expect((await chooseSource(p, { ...state, binary: "/elsewhere" })).fresh).toBe(true);
    fs.writeFileSync(p.baseBin, "pristine but longer");
    expect((await chooseSource(p, state)).fresh).toBe(true);
  });

  it("takes the binary as tweakcc's when tweakcc keeps no record", async () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "binary");
    expect(await fromTweakcc(p)).toBe(true);
    fs.writeFileSync(p.appliedJson, JSON.stringify({ binaries: {} }));
    expect(await fromTweakcc(p)).toBe(true);
  });

  it("takes the binary as tweakcc's only when it is the one tweakcc recorded", async () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "from tweakcc");
    const record = (binaries: object) => fs.writeFileSync(p.appliedJson, JSON.stringify({ binaries }));
    record({ [p.binary]: { version: "1.0.0", ...(await stampOf(p.binary)) } });
    expect(await fromTweakcc(p)).toBe(true);

    // tweakcc puts its unpatched backup in place while it applies.
    fs.writeFileSync(p.binary, "unpatched backup");
    expect(await fromTweakcc(p)).toBe(false);
    // A new Claude Code version sits at a path tweakcc has not patched yet.
    record({ "/versions/0.9.0": await stampOf(p.binary) });
    expect(await fromTweakcc(p)).toBe(false);
  });
});
