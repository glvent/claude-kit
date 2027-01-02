// Matches one minified identifier.
export const id = "[$\\w]+";

// A minified name as regex text: its "$" would match a line end.
export const esc = (name: string): string => name.replace(/\$/g, "\\$");

// A regex whose source writes `ID` for a minified identifier.
export const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

// Rewrites one anchor. Returns null when the anchor is not in this module, so
// the engine can tell "other module" from "already patched".
export function rewrite(src: string, marker: string, re: RegExp, fn: (...m: any[]) => string): string | null {
  if (src.includes(marker)) return src;
  return re.test(src) ? src.replace(re, (...m) => marker + fn(...m)) : null;
}

// The module's local name for Ink's Box: the component most often built with a
// flexDirection prop. Builds rename it (2.1.323 had "s", 2.1.332 has "g").
export function boxName(src: string): string | undefined {
  const counts = new Map<string, number>();
  for (const [, name] of src.matchAll(new RegExp(`(?<![$\\w])[$\\w]\\((${id}),\\{flexDirection:`, "g")))
    counts.set(name as string, (counts.get(name as string) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
