// Parses every rewritten module before repack, so a bad rewrite fails its
// feature instead of producing a binary that cannot start.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SyntaxGate } from "../types.ts";

type GateOptions = { tmpDir?: string; concurrency?: number; node?: string };

const MAX_LINE = 400;

// stderr goes to a file, not a pipe: on failure node prints the offending source
// line (single lines of several megabytes here), which overflows exec's maxBuffer,
// and node exits before a piped stderr has drained, so the SyntaxError line is lost.
function runCheck(node: string, file: string): Promise<{ code: number | null; stderr: string }> {
  const errFile = `${file}.err`;
  const fd = fs.openSync(errFile, "w");
  return new Promise<number | null>((resolve, reject) => {
    const child = spawn(node, ["--check", file], { stdio: ["ignore", "ignore", fd] });
    child.on("error", reject);
    child.on("close", resolve);
  })
    .then((code) => ({ code, stderr: code === 0 ? "" : fs.readFileSync(errFile, "utf8") }))
    .finally(() => {
      fs.closeSync(fd);
      fs.rmSync(errFile, { force: true });
    });
}

function firstError(stderr: string): string {
  const lines = stderr.split("\n");
  const hit = lines.find((l) => l.startsWith("SyntaxError"));
  const line = hit ?? [...lines].reverse().find((l) => l.trim() !== "") ?? "node --check failed";
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}...` : line;
}

export function createGate(opts: GateOptions = {}): SyntaxGate {
  const node = opts.node ?? process.execPath;
  const concurrency = Math.max(1, opts.concurrency ?? os.availableParallelism());
  return async (modules) => {
    const failures = new Map<string, string>();
    const dir = fs.mkdtempSync(path.join(opts.tmpDir ?? os.tmpdir(), "claude-skin-gate-"));
    try {
      const queue = [...modules];
      let n = 0;
      const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const [name, src] = item;
          const file = path.join(dir, `${n++}.mjs`);
          fs.writeFileSync(file, src);
          try {
            const { code, stderr } = await runCheck(node, file);
            if (code !== 0) failures.set(name, firstError(stderr));
          } finally {
            fs.rmSync(file, { force: true });
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    return failures;
  };
}

export const checkSyntax: SyntaxGate = createGate();
