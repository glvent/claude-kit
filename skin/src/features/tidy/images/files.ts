// Finding images on disk, the session's pasted ones and files a reply names,
// and sizing them for a box.
import fs from "node:fs";
import os from "node:os";
import { sessionId } from "@host";
import { type CellBox, HEAD_BYTES, type ImageFormat, fitImage, imageSize } from "./png.ts";

/** An image found on disk: its number (0 for a file a reply names), file, format, title, pixel size and thumbnail cells. */
export type Pic = { n: number; path: string; format: ImageFormat; label: string; w: number; h: number; columns: number; rows: number };

// VS Code and Zed terminals draw no pixels, so they get no previews at all.
const NO_PREVIEW_TERMINALS = new Set(["vscode", "zed"]);

/** Whether this terminal draws no pixels, so no thumbnails. */
export const hidden = (): boolean => NO_PREVIEW_TERMINALS.has(process.env.TERM_PROGRAM?.toLowerCase() ?? "");

const sanitize = (p: string) => p.replace(/[^a-zA-Z0-9]/g, "-");

let tmpOverride: string[] | null = null;

/** Replaces the folders searched for `claude-<uid>`. Tests use it; `null` restores the defaults. */
export const setTmpRoots = (roots: string[] | null): void => {
  tmpOverride = roots;
};

// The engine keeps pasted images as <tmp>/claude-<uid>/<project>/<session>/images/<n>.png.
// <project> follows the session's cwd when the paste happened, so one session can
// spread its images over several project folders after a `cd`.
let dirCache: { key: string; dirs: string[] } | null = null;
type Size = { w: number; h: number; format: ImageFormat };
const sizeCache = new Map<string, Size>();

/** Forgets the folders and sizes found so far. Tests use it. */
export const resetFiles = (): void => {
  dirCache = null;
  sizeCache.clear();
};

const dirsIn = (path: string): string[] => {
  try {
    return fs.readdirSync(path, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
};

// Every images folder of this session, the current project's first.
const imagesDirs = (session: string, fresh: boolean): string[] => {
  const projects = [...new Set([process.cwd(), process.env.CLAUDE_PROJECT_DIR].filter((p): p is string => !!p))].map(sanitize);
  const key = `${session}|${projects.join("|")}`;
  if (!fresh && dirCache?.key === key) return dirCache.dirs;

  const tmpRoots = tmpOverride ?? ["/private/tmp", "/tmp"];
  const custom = process.env.CLAUDE_CODE_TMPDIR;
  if (!tmpOverride && custom) tmpRoots.unshift(custom);

  const first: string[] = [];
  const rest: string[] = [];
  for (const tmp of tmpRoots) {
    for (const name of dirsIn(tmp).filter((d) => d.startsWith("claude-"))) {
      const base = `${tmp}/${name}`;
      // The current project's folder, by its sanitized name.
      for (const p of projects) {
        const dir = `${base}/${p}/${session}/images`;
        if (fs.existsSync(dir)) first.push(dir);
      }
      // Any other project folder holding this session: earlier cwds, and long names the engine shortened.
      for (const d of dirsIn(base)) {
        if (projects.includes(d)) continue;
        const dir = `${base}/${d}/${session}/images`;
        if (fs.existsSync(dir)) rest.push(dir);
      }
    }
  }
  const dirs = [...new Set([...first, ...rest])];
  dirCache = { key, dirs };
  return dirs;
};

const sizeOf = (path: string): Size | null => {
  const cached = sizeCache.get(path);
  if (cached) return cached;
  let size: Size | null = null;
  try {
    const fd = fs.openSync(path, "r");
    try {
      const head = Buffer.alloc(HEAD_BYTES);
      const read = fs.readSync(fd, head, 0, HEAD_BYTES, 0);
      size = imageSize(new Uint8Array(head.buffer, head.byteOffset, read));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    size = null;
  }
  // A file still being written has no header yet: read it again next time.
  if (size) sizeCache.set(path, size);
  return size;
};

/** The pasted images of this session among `nums`, sized to fit `box`. */
export const pics = (nums: number[], box: CellBox): Pic[] => {
  const session = sessionId();
  const find = (fresh: boolean) => {
    const dirs = imagesDirs(session, fresh);
    const found = new Map<number, string>();
    for (const n of nums) {
      for (const dir of dirs) {
        const path = `${dir}/${n}.png`;
        if (fs.existsSync(path)) {
          found.set(n, path);
          break;
        }
      }
    }
    return found;
  };

  // A miss can mean a folder made since the last scan: scan again once.
  let found = find(false);
  if (found.size < nums.length) found = find(true);

  const out: Pic[] = [];
  for (const n of nums) {
    const path = found.get(n);
    if (!path) continue;
    const size = sizeOf(path) ?? { w: 16, h: 9, format: "png" as const };
    out.push({ n, path, label: `Image #${n}`, ...size, ...fitImage(size.w, size.h, box) });
  }
  return out;
};

/** The image file at `path`, sized to fit `box`; null when it is missing, still being written, or not a PNG, JPEG, GIF or WebP. */
export const picAt = (path: string, box: CellBox): Pic | null => {
  const file = path.startsWith("~/") ? `${os.homedir()}${path.slice(1)}` : path;
  const size = sizeOf(file);
  if (!size) return null;
  return { n: 0, path: file, label: file.slice(file.lastIndexOf("/") + 1), ...size, ...fitImage(size.w, size.h, box) };
};
