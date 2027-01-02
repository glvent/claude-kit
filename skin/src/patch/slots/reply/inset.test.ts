import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, slotMessageInset } from "./inset.ts";

// Text cut from around the message row in Claude Code 2.1.332, with what the
// legacy patch made of the same text.
const { excerpt, legacy } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/reply/inset.json", import.meta.url), "utf8")).slots.row as {
  excerpt: string;
  legacy: string;
};

/** Legacy's prompt test on message `h`, as it wrote it. */
const legacyTest = (legacy.match(/\}\)\((!\(h\.type==="attachment"[^]*?\)\)\)\))/) as RegExpMatchArray)[1] as string;

describe("slotMessageInset", () => {
  const out = slotMessageInset(excerpt) as string;

  it("with the legacy choices is the legacy patch", () => {
    const asLegacy = out
      .replace('__claudeSkin.value("message.inset",0,{message:h})', legacyTest)
      .replace("Math.max(1,Et-__csX*2)", "Math.max(1,Et-4)")
      .replace("paddingX:__csX", "paddingX:2")
      .replaceAll("__csRow", "row")
      .replaceAll("__csX", "inset");
    expect(asLegacy).toBe(legacy.replace("/*inset-messages*/", ""));
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotMessageInset("let a=1;\nexport{a};\n")).toBeNull();
    expect(slotMessageInset(out)).toBe(out);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
    for (const slot of features.flatMap((f) => f.slots ?? [])) expect(out).toContain(`("${slot}"`);
  });

});

