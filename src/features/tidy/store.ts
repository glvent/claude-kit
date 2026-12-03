// Settings that outlive the process, such as the `/fold-prompts` default: a
// JSON object in `store.json` next to the bundle (the claude-skin home).
// Reads and writes never throw; a missing or broken file reads as empty.
import fs from "node:fs";
import path from "node:path";

let file = typeof __dirname === "string" ? path.join(__dirname, "store.json") : "";

/** Points the store at another file. Tests use it. */
export const setStoreFile = (next: string): void => {
  file = next;
};

const readAll = (): Record<string, unknown> => {
  try {
    const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    return typeof data === "object" && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

export const storeGet = (key: string): unknown => readAll()[key];

export const storeSet = (key: string, value: unknown): void => {
  if (!file) return;
  try {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify({ ...readAll(), [key]: value }, null, 2)}\n`);
    fs.renameSync(tmp, file);
  } catch {
    // Best effort: the setting still holds for this process.
  }
};
