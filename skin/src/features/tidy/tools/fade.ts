// The colors a folded body's last lines fade through, top to bottom.
//
// A terminal has no transparency, so a fade is a run of solid colors. Where
// the person's theme is a custom one whose text and panel colors are known,
// each line is drawn as if under a veil of the terminal's own background,
// thicker line by line: its text and the panel behind it sink toward the
// terminal, and the panel's bottom edge stays a shade lighter than the
// terminal, so it still reads as the panel's edge. Otherwise it falls back to
// the theme's own greys on the panel as it is.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { color, parseColor, type Rgb } from "../../../tokens/color.ts";

export type FadeStep = { color: string; backgroundColor?: string; dimColor?: boolean };

/** The fading lines' colors, top to bottom, and the color of the panel's bottom edge under them when it fades too. */
export type Fade = { steps: ReadonlyArray<FadeStep>; edge?: string };

// How thick the veil is over the bottom edge: short of the whole terminal
// color, so the edge stays a shade lighter than the terminal.
const EDGE_VEIL = 0.85;

// How thick the veil is over each fading line, in even steps up to the edge's
// so the fade is gradual.
const FADE_LINES = 8;
const VEIL = Array.from({ length: FADE_LINES }, (_, i) => ((i + 1) / (FADE_LINES + 1)) * EDGE_VEIL);

/** Theme keys that work under any theme, built-in or custom. */
export const FALLBACK: Fade = {
  steps: [{ color: color.foldDim }, { color: color.foldHint }, { color: color.foldHint, dimColor: true }],
};

const hexOf = (c: Rgb): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

export const mix = (from: Rgb, to: Rgb, t: number): string =>
  hexOf([0, 1, 2].map((i) => (from[i] as number) + ((to[i] as number) - (from[i] as number)) * t) as Rgb);

const parse = (value: unknown): Rgb | undefined => (typeof value === "string" ? parseColor(value.trim()) : undefined);

/** The fade for a theme's text and panel colors over the terminal's, or none when one is unknown. */
export const fadeFor = (text: unknown, panel: unknown, terminal: unknown = color.terminalBackground): Fade | undefined => {
  const [fg, bg, under] = [parse(text), parse(panel), parse(terminal)];
  if (!fg || !bg || !under) return undefined;
  return {
    steps: VEIL.map((t) => ({ color: mix(fg, under, t), backgroundColor: mix(bg, under, t) })),
    edge: mix(bg, under, EDGE_VEIL),
  };
};

const configDir = (): string => process.env.CLAUDE_CONFIG_DIR ?? `${homedir()}/.claude`;

/** The fade for the config under `dir`: its theme if custom, else the fallback. */
export const loadFade = (dir: string, panelKey: string): Fade => {
  try {
    const settings = JSON.parse(readFileSync(`${dir}/settings.json`, "utf8"));
    const theme: unknown = settings?.theme;
    if (typeof theme !== "string" || !theme.startsWith("custom:")) return FALLBACK;
    const file = JSON.parse(readFileSync(`${dir}/themes/${theme.slice("custom:".length)}.json`, "utf8"));
    const colors = file?.overrides ?? {};
    return fadeFor(colors.text, colors[panelKey]) ?? FALLBACK;
  } catch {
    return FALLBACK;
  }
};

let cached: Fade | undefined;

/** The fade for the session's theme, read once per process. */
export const fadeOf = (): Fade => (cached ??= loadFade(configDir(), color.promptBackground));

/** Drops the cached fade, for tests. */
export const forgetFade = (): void => {
  cached = undefined;
};
