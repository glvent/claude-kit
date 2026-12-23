import fs from "node:fs";
import path from "node:path";

export interface Recent {
  id: string;
  title: string;
  modified: number;
  gitBranch?: string;
  tag?: string;
  agentSetting?: string;
  prNumber?: number;
}

const filename = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.jsonl$/i;
const clean = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180)
    : "";

// Only the first prompt and recent labels are needed. Never parse a whole
// conversation or send transcript rows to the UI worker.
function summary(project: string, name: string): Recent | undefined {
  const fd = fs.openSync(path.join(project, name), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return;
    const id = name.slice(0, -6);
    const window = 16384;
    const read = (offset: number, size: number) => {
      const buf = Buffer.alloc(size);
      return buf.toString("utf8", 0, fs.readSync(fd, buf, 0, size, offset));
    };
    const sample = stat.size <= 2 * window ? read(0, stat.size) : read(0, window) + "\n" + read(stat.size - window, window);
    const item: Recent = { id, modified: stat.mtimeMs, title: "" };
    let custom = "",
      generated = "",
      prompt = "",
      last = "";
    for (const line of sample.split("\n")) {
      if (!line.startsWith("{")) continue;
      try {
        const row = JSON.parse(line);
        if (row.sessionId !== id || row.isSidechain) continue;
        if (row.type === "custom-title") custom = clean(row.customTitle);
        if (row.type === "ai-title") generated = clean(row.aiTitle);
        if (row.type === "tag") item.tag = clean(row.tag);
        if (row.type === "agent-setting") item.agentSetting = clean(row.agentSetting);
        if (row.type === "pr-link" && Number.isSafeInteger(row.prNumber)) item.prNumber = row.prNumber;
        if (row.gitBranch) item.gitBranch = clean(row.gitBranch);
        if (row.type === "last-prompt") last = clean(row.lastPrompt);
        if (row.type === "user" && !row.isMeta && !prompt) {
          const body = row.message?.content;
          const text = clean(Array.isArray(body) ? body.find((part) => part?.type === "text")?.text : body);
          if (!text.startsWith("<")) prompt = text;
        }
      } catch {
        // The first or last line can be incomplete.
      }
    }
    item.title = custom || generated || prompt || last;
    return item.title ? item : undefined;
  } finally {
    fs.closeSync(fd);
  }
}

export function recent(transcript: string): Recent[] {
  const current = path.basename(transcript);
  if (!path.isAbsolute(transcript) || !filename.test(current)) return [];
  const project = path.dirname(transcript);
  const files = fs.readdirSync(project, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isFile() || entry.name === current || !filename.test(entry.name)) return [];
    const stat = fs.lstatSync(path.join(project, entry.name), { throwIfNoEntry: false });
    return stat?.isFile() ? [{ name: entry.name, modified: stat.mtimeMs }] : [];
  });
  const rows: Recent[] = [];
  for (const file of files.sort((a, b) => b.modified - a.modified).slice(0, 200)) {
    try {
      const item = summary(project, file.name);
      if (item) rows.push(item);
    } catch {
      // A session may disappear or become unreadable while the picker opens.
    }
  }
  return rows;
}
