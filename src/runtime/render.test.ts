import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ABI } from "./abi.ts";
import { hasRuntime, renderRuntime } from "./render.ts";

const out = () => renderRuntime({ slots: ["b", "a", "b"], host: ["Z", "Y", "Z"] });

describe("renderRuntime", () => {
  it("starts with the marker and expression, and ends with `);\\n`", () => {
    const code = out();
    expect(code.startsWith("/*claude-skin:runtime*/globalThis.__claudeSkin??=(")).toBe(true);
    expect(code.endsWith(");\n")).toBe(true);
  });

  it("holds sorted, de-duplicated slots and host as JSON, and the ABI", () => {
    const code = out();
    expect(code).toContain('["a","b"]');
    expect(code).toContain('["Y","Z"]');
    expect(code.trimEnd().endsWith(`})(${ABI},["a","b"],["Y","Z"]);`)).toBe(true);
  });

  it("leaves no placeholder", () => {
    expect(out()).not.toContain("__CLAUDE_SKIN_");
  });

  it("declares no top-level names: it passes node --check after a host's own vars", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-render-"));
    try {
      const file = path.join(dir, "m.mjs");
      fs.writeFileSync(file, `var m=1,R=2,p=3;\n${out()}`);
      execFileSync(process.execPath, ["--check", file]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("hasRuntime", () => {
  it("is true for the output", () => expect(hasRuntime(out())).toBe(true));
  it("is false for other text", () => expect(hasRuntime("var a=1;")).toBe(false));
});
