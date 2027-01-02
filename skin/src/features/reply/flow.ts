// Flow Icons (dawn) before file and folder paths in Claude's replies. Each
// icon is a glyph in ~/Library/Fonts/FlowIconsDawn.otf, at the code point the
// icon map gives, built by ~/.tweakcc/flow-icons/build.py along with the map.
// The glyph takes its icon's main color, dimmed, so terminals that ignore the
// font's color SVGs still show a tinted outline. The user's own prompts stay
// as typed.
//
// The path text takes the same dimmed color, muted toward gray, and is an
// OSC 8 file:// link, so the fullscreen renderer underlines it on hover
// (curly) and opens it on click. Two spaces follow the icon: Ghostty draws a
// symbol followed by a space two cells wide, so the second space is the
// visible gap.
//
// Plain text: a path gets an icon when it exists on disk, ends in "/", has a
// "/" and a file extension, or is a known file name such as "package.json".
// Inline code: the whole span must be a path. A bare name such as `a.ts` also
// counts when it exists on disk, or when its extension is known and is not a
// common property name such as `console.log`. "and/or", URLs and "Node.js"
// get no icon.
//
// With `tidy` on, a path reads shorter: the session's scratchpad folder shows
// as "scratchpad" and the home folder as "~". The link still opens the full
// path.
//
// The callbacks read the icon map once and stat each path once; both are
// cached for the session.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { BundleFeature } from "../feature.ts";

/** One icon: its glyph's code point and its main color. */
export type Icon = [codePoint: number, hex: string];

/** The map build.py writes. */
export type IconMap = {
  icons: Record<string, Icon>;
  file: string;
  folder: string;
  fileNames: Record<string, string>;
  fileExtensions: Record<string, string>;
  folderNames: Record<string, string>;
};

/** Extensions that are also common identifiers after a dot. */
const VAGUE = new Set(
  (
    "log env config lock key back build class command comp conf diff feature features font fonts lib lang manifest option patch " +
    "project prop props pub raw red rest secret settings step sub tag template todo tree url wrap api bin cmd dot img inc mine " +
    "pipeline prefs readme res ruleset strings unity wire dat cache new old orig temp tmp local test spec min next prev self parse format"
  ).split(" "),
);

/** How much the icon's color keeps, and how far the path text moves toward gray. */
const DIM = 0.85;
const MUTE = 0.3;
const GRAY = 128;

const ESC = "\x1b";
const BEL = "\x07";
const fg = (rgb: number[]): string => `${ESC}[38;2;${rgb.join(";")}m`;
const FG_END = `${ESC}[39m`;
const link = (url: string, text: string): string => `${ESC}]8;;${url}${BEL}${text}${ESC}]8;;${BEL}`;

const home = (p: string): string => p.replace(/^~(?=\/|$)/, process.env.HOME || "~");

/** The icon color's channels, dimmed. */
const dimmed = (hex: string): number[] => [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * DIM));

/** The icon color, dimmed, as "#rrggbb". */
export const dimHex = (hex: string): string => `#${dimmed(hex).map((v) => v.toString(16).padStart(2, "0")).join("")}`;

// A path, with an optional ":line", ":line:col" or ":line-line" after it.
const PATH = /(?<![\w/.~:@$\\-])(?:~\/|\.{1,2}\/|\/)?(?:[\w.@+-]+\/)*[\w.@+-]*[\w@+-]\/?(?=(?::\d+(?::\d+)?(?:-\d+)?)?(?![\w/@+-]|\.\w))/g;
const CODE = /^((?:~\/|\.{1,2}\/|\/)?(?:[\w.@+-]+\/)*[\w.@+-]*[\w@+-]\/?)(?::\d+(?::\d+)?(?:-\d+)?)?$/;

// Claude Code's session scratchpad: /private/tmp/claude-<uid>/s/<id>/scratchpad.
const SCRATCHPAD = /^(?:\/private)?\/tmp\/claude-\d+\/s\/[\w-]+\/scratchpad(?=\/|$)/;

/** `shown` with the scratchpad folder as "scratchpad" and the home folder as "~". */
export const shorten = (shown: string, homeDir = process.env.HOME || ""): string => {
  if (SCRATCHPAD.test(shown)) return shown.replace(SCRATCHPAD, "scratchpad");
  if (homeDir && (shown === homeDir || shown.startsWith(`${homeDir}/`))) return `~${shown.slice(homeDir.length)}`;
  return shown;
};

/** Icon lookup and painting over one map. `stat` tells a file from a folder; null when neither. `tidy` shortens paths. */
export function icons(map: IconMap, stat: (file: string) => "file" | "dir" | null, { tidy = false }: { tidy?: boolean } = {}) {
  const kinds = new Map<string, "file" | "dir" | null>();
  const kind = (p: string) => {
    let k = kinds.get(p);
    if (k === undefined) kinds.set(p, (k = stat(home(p))));
    return k;
  };

  /** The icon for path `p`, or null. `code` is true for an inline code span, which may be a bare name. */
  const icon = (p: string, code: boolean): Icon | null => {
    const clean = p.replace(/\/+$/, "");
    const base = clean.slice(clean.lastIndexOf("/") + 1).toLowerCase();
    if (!base || /^\.+$/.test(base)) return null;
    const k = p.endsWith("/") ? "dir" : kind(clean);
    let name: string | undefined;
    if (k === "dir") name = map.folderNames[base] ?? map.folder;
    else {
      name = map.fileNames[base];
      let ext: string | null = null;
      if (!name)
        for (let i = base.indexOf("."); i !== -1; i = base.indexOf(".", i + 1)) {
          const e = base.slice(i + 1);
          if (map.fileExtensions[e]) {
            ext = e;
            name = map.fileExtensions[e];
            break;
          }
        }
      if (k !== "file") {
        const named = map.fileNames[base] && base.includes(".");
        const slashed = clean.includes("/") && /\.\w+$/.test(base);
        const bare = code && ext && !VAGUE.has(ext) && /^[\w.@+-]+$/.test(base);
        if (!(named || slashed || bare)) return null;
      }
      name ??= map.file;
    }
    return map.icons[name] ?? null;
  };

  const url = (p: string): string => {
    try {
      return new URL(encodeURI(home(p.replace(/\/+$/, ""))), `file://${encodeURI(process.cwd().replace(/\/?$/, "/"))}`).href;
    } catch {
      return "";
    }
  };

  /** The icon, two spaces, and `shown` in the muted color, linked to `p` when `linked`. Null with no icon. */
  const paint = (p: string, shown: string, code: boolean, linked: boolean): string | null => {
    const found = icon(p, code);
    if (!found) return null;
    const rgb = dimmed(found[1]);
    let text = fg(rgb.map((v) => Math.round(v * (1 - MUTE) + GRAY * MUTE * DIM))) + (tidy ? shorten(shown) : shown) + FG_END;
    const u = linked ? url(p) : "";
    if (u) text = link(u, text);
    return `${fg(rgb)}${String.fromCodePoint(found[0])}${FG_END}  ${text}`;
  };

  return {
    icon,
    /** Plain text with each path painted. */
    text: (s: string): string => (!s || !/[/.]/.test(s) ? s : s.replace(PATH, (m) => (/[/.]/.test(m) ? (paint(m, m, false, true) ?? m) : m))),
    /** An inline code span that is a path, painted, or null. Inside a link it gets no link of its own. */
    code: (s: string, inLink: boolean): string | null => {
      const m = CODE.exec(s);
      return m ? paint(m[1] as string, s, true, !inLink) : null;
    },
  };
}

const DEFAULT_MAP = path.join(process.env.TWEAKCC_CONFIG_DIR || path.join(os.homedir(), ".tweakcc"), "flow-icons/map.json");

const stat = (file: string): "file" | "dir" | null => {
  try {
    return fs.statSync(file).isDirectory() ? "dir" : "file";
  } catch {
    return null;
  }
};

/** Icons over the map at `file`, read on first use. No map, no icons. */
const lazy = (file: string, tidy: boolean) => {
  let made: ReturnType<typeof icons> | null | undefined;
  return () => {
    if (made === undefined) {
      try {
        made = icons(JSON.parse(fs.readFileSync(file, "utf8")) as IconMap, stat, { tidy });
      } catch {
        made = null;
      }
    }
    return made;
  };
};

type Options = { map?: string; tidy?: boolean };

/** Icons before paths in replies, and a curly hover underline on file links. `tidy`, on by default, shortens paths. */
export const flow = ({ map = DEFAULT_MAP, tidy = true }: Options = {}): BundleFeature => {
  const get = lazy(map, tidy);
  return {
    name: "flow",
    host: [],
    value: {
      "markdown.text": (stock) => get()?.text(stock as string) ?? stock,
      "markdown.codespan": (stock, ctx) => {
        const { text, inLink } = ctx as { text: string; inLink: boolean };
        return get()?.code(text, inLink) ?? stock;
      },
      "link.underline": (stock, ctx) => {
        const { link: href } = ctx as { link: unknown };
        return typeof href === "string" && href.startsWith("file:") ? "curly" : stock;
      },
    },
  };
};

/** "@" mentions in the prompt bar take their icon's dimmed color, with no icon. A mention with no icon keeps the highlighter's. */
export const flowMentions = ({ map = DEFAULT_MAP }: Options = {}): BundleFeature => {
  const get = lazy(map, false);
  return {
    name: "flowMentions",
    host: [],
    props: {
      "prompt.mention": (stock, ctx) => {
        const { text, paint } = ctx as { text: string; paint: (hex: string) => (s: string) => string };
        const found = get()?.icon(text.slice(1), true);
        if (!found) return stock;
        const tint = dimHex(found[1]);
        return { ...(stock as object), color: tint, style: paint(tint) };
      },
    },
  };
};
