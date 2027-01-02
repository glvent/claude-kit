// Draws one component in this terminal, under npm ink, with the active
// theme's colors and the test host's fakes. A component's preview module,
// `<Name>.preview.tsx` beside it, sets up its props and fakes; without one the
// component gets `--props`.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Paths } from "../paths.ts";
import { activeTheme } from "../sync/theme.ts";
import { AREAS } from "./new.ts";

export type PreviewFlags = { name: string; props?: string; cols?: number; rows?: number; wait?: number };

/** The component file and its preview module, if any, for `name`. */
export function findComponent(repo: string, name: string): { file: string; preview: string | null } | null {
  for (const dir of ["primitives", ...AREAS].map((d) => path.join("src/components", d))) {
    const file = path.join(repo, dir, `${name}.tsx`);
    if (!fs.existsSync(file)) continue;
    const preview = path.join(repo, dir, `${name}.preview.tsx`);
    return { file, preview: fs.existsSync(preview) ? preview : null };
  }
  return null;
}

/** The entry esbuild bundles: set the theme and fakes, render, and unmount after `wait` ms. Its `done` settles then. */
export function previewEntry(o: {
  name: string;
  file: string;
  preview: string | null;
  props: unknown;
  theme: Record<string, string>;
  cols: number;
  rows: number;
  wait: number;
  host: string;
}): string {
  const make = o.preview
    ? `import make from ${JSON.stringify(o.preview)};`
    : `import { ${o.name} as C } from ${JSON.stringify(o.file)};\nconst make = () => jsx(C, { stock: () => null, ...${JSON.stringify(o.props)} });`;
  return `import { render } from "ink";
import { jsx } from "react/jsx-runtime";
import { fake, theme } from ${JSON.stringify(o.host)};
${make}
Object.assign(theme, ${JSON.stringify(o.theme)});
fake.columns = ${o.cols};
fake.rows = ${o.rows};
const app = render(make(), { patchConsole: false, exitOnCtrlC: true });
export const done = new Promise((resolve) => setTimeout(() => { app.unmount(); resolve(app.waitUntilExit()); }, ${o.wait}));
`;
}

export async function preview(paths: Paths, flags: PreviewFlags, log: (line: string) => void): Promise<number> {
  const found = findComponent(paths.repo, flags.name);
  if (!found) {
    log(`claude-skin: no component ${flags.name} in src/components`);
    return 1;
  }
  let props: unknown = {};
  if (flags.props !== undefined) {
    try {
      props = JSON.parse(flags.props);
    } catch (e) {
      log(`claude-skin: --props is not JSON: ${e instanceof Error ? e.message : String(e)}`);
      return 2;
    }
    if (found.preview) log(`claude-skin: ${path.relative(paths.repo, found.preview)} sets the props, so --props is ignored`);
  }
  const host = path.join(paths.repo, "src/host/preview.tsx");
  const entry = previewEntry({
    ...found,
    name: flags.name,
    props,
    theme: activeTheme(paths.claudeDir).colors,
    cols: flags.cols ?? process.stdout.columns ?? 100,
    rows: flags.rows ?? process.stdout.rows ?? 40,
    wait: flags.wait ?? 300,
    host,
  });
  // Inside the repo, so ink and react resolve from its node_modules.
  const out = path.join(paths.repo, "node_modules/.claude-skin", `preview-${process.pid}.mjs`);
  const esbuild = await import("esbuild");
  try {
    await esbuild.build({
      stdin: { contents: entry, resolveDir: paths.repo, loader: "tsx" },
      outfile: out,
      bundle: true,
      format: "esm",
      platform: "node",
      jsx: "automatic",
      packages: "external",
      logLevel: "silent",
      alias: { "@host": host },
    });
  } catch (e) {
    const errors = (e as { errors?: { text: string; location: { file: string; line: number } | null }[] }).errors;
    for (const err of errors ?? [{ text: e instanceof Error ? e.message : String(e), location: null }])
      log(err.location ? `${err.location.file}:${err.location.line}: ${err.text}` : err.text);
    return 1;
  }
  let done: Promise<unknown>;
  try {
    ({ done } = (await import(pathToFileURL(out).href)) as { done: Promise<unknown> });
  } finally {
    fs.rmSync(out, { force: true });
  }
  await done;
  return 0;
}
