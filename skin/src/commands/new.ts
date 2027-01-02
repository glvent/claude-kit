// `claude-skin new`: a feature, component or slot group with its test, ready to
// fill in. It writes new files only, and prints the lines that register them,
// since where a feature sits in the config's order is the author's choice.
import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";
import type { ModuleSet } from "../types.ts";

export type NewKind = "feature" | "component" | "slot";

type File = { path: string; text: string };
type Plan = { files: File[]; register: string[] };

/** The parts of the screen that features, components and slots are grouped by. */
export const AREAS = ["reply", "prompt", "session", "activity"];

const CAMEL = /^[a-z][A-Za-z0-9]*$/;
const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const cap = (s: string): string => s[0]?.toUpperCase() + s.slice(1);
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text around `anchor` in the one stock module that has it once. */
export function cutFixture(set: ModuleSet, anchor: string, span = 600): { module: string; excerpt: string } {
  const hits = set.sources.flatMap((src, i) => {
    const at = src.indexOf(anchor);
    if (at < 0) return [];
    if (src.indexOf(anchor, at + 1) >= 0) throw new Error(`--anchor is in ${set.names[i]} more than once; give more of the text`);
    return [{ i, at }];
  });
  if (hits.length === 0) throw new Error("--anchor is in no module of the stock binary");
  if (hits.length > 1) throw new Error(`--anchor is in ${hits.length} modules: ${hits.map((h) => set.names[h.i]).join(", ")}; give more of the text`);
  const { i, at } = hits[0] as { i: number; at: number };
  const src = set.sources[i] as string;
  return { module: set.names[i] as string, excerpt: src.slice(Math.max(0, at - span), at + anchor.length + span) };
}

export function featureFiles(area: string, name: string): Plan {
  return {
    files: [
      {
        path: `src/features/${area}/${name}.ts`,
        text: `// TODO: what ${name} changes, in the words a user would see it in.
import type { BundleFeature } from "../feature.ts";

/** TODO: one line for the config's reader. */
export const ${name} = (): BundleFeature => ({
  name: "${name}",
  host: [],
  value: {},
});
`,
      },
      {
        path: `src/features/${area}/${name}.test.ts`,
        text: `import { describe, expect, it } from "vitest";
import { ${name} } from "./${name}.ts";

describe("${name}", () => {
  it("is named as the config lists it", () => {
    expect(${name}().name).toBe("${name}");
  });
});
`,
      },
    ],
    register: [`claude-skin.config.ts: import { ${name} } from "./src/features/${area}/${name}.ts"; and add ${name}() to features`],
  };
}

export function componentFiles(area: string, name: string): Plan {
  return {
    files: [
      {
        path: `src/components/${area}/${name}.tsx`,
        text: `import { Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { color } from "../../tokens/color.ts";

/** TODO: what the row draws, and when it gives the stock row back. */
export function ${name}({ text, stock }: { text: string } & FillProps) {
  if (!text) return stock();
  return <Text color={color.branch}>{text}</Text>;
}
`,
      },
      {
        path: `src/components/${area}/${name}.test.tsx`,
        text: `import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { resetHost } from "../../host/testing.tsx";
import { ${name} } from "./${name}.tsx";

const stock = () => <Text>stock</Text>;

beforeEach(resetHost);

describe("${name}", () => {
  it("draws its text", () => {
    expect(render(<${name} text="hello" stock={stock} />).lastFrame()).toBe("hello");
  });

  it("gives the stock row back with no text", () => {
    expect(render(<${name} text="" stock={stock} />).lastFrame()).toBe("stock");
  });
});
`,
      },
      {
        path: `src/components/${area}/${name}.preview.tsx`,
        text: `// What \`claude-skin preview ${name}\` draws.
import { Text } from "@host";
import { ${name} } from "./${name}.tsx";

export default () => <${name} text="hello" stock={() => <Text>stock</Text>} />;
`,
      },
    ],
    register: [`a feature's fill: import { ${name} } from "../../components/${area}/${name}.tsx" and return it from the slot's callback`],
  };
}

export function slotFiles(area: string, group: string, anchor: string, cut: { module: string; excerpt: string }, version: string): Plan {
  const fn = `slot${cap(group)}`;
  const slot = `${group}.todo`;
  return {
    files: [
      {
        path: `src/patch/slots/${area}/${group}.ts`,
        text: `// TODO: what the ${group} slots hand the bundle. They expose things and make
// no look decisions; with no bundle every slot gives the stock value back.
import type { Feature } from "../../../types.ts";
import { one } from "../../inject.ts";

/** TODO: \`value\` slot \`${slot}\`, and what its ctx holds. */
export function ${fn}(src: string): string | null {
  if (src.includes('__claudeSkin.value("${slot}",')) return src;
  // TODO: an anchor that names minified identifiers with ID, not their letters.
  const m = one(src, new RegExp(${JSON.stringify(escape(anchor))}), "${group}");
  if (!m) return null;
  const at = m.index as number;
  return \`\${src.slice(0, at)}__claudeSkin.value("${slot}",\${m[0]})\${src.slice(at + m[0].length)}\`;
}

export const patches = [${fn}];

export const features: Feature[] = [{ name: "${group}", patches: ["${fn}"], unique: true, slots: ["${slot}"] }];
`,
      },
      {
        path: `src/patch/slots/${area}/${group}.test.ts`,
        text: `import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, patches, ${fn} } from "./${group}.ts";

// Text cut from around the anchor in Claude Code ${version}.
type Cut = { module: string; excerpt: string };
const { slots } = JSON.parse(fs.readFileSync(new URL("../../fixtures/slots/${area}/${group}.json", import.meta.url), "utf8")) as {
  slots: Record<"${group}", Cut>;
};

describe("${fn}", () => {
  const { excerpt } = slots.${group};

  it("hands the bundle the stock value", () => {
    expect(${fn}(excerpt)).toContain('__claudeSkin.value("${slot}",');
  });

  it("returns null elsewhere and its own result unchanged", () => {
    for (const p of patches) expect(p("let a=1;\\nexport{a};\\n")).toBeNull();
    const once = ${fn}(excerpt) as string;
    expect(${fn}(once)).toBe(once);
  });

  it("names its patches and slots in features", () => {
    const names = new Set(patches.map((p) => p.name));
    for (const f of features) for (const p of f.patches) expect(names.has(p)).toBe(true);
  });
});
`,
      },
      {
        path: `src/patch/fixtures/slots/${area}/${group}.json`,
        text: `${JSON.stringify({ version, slots: { [group]: cut } }, null, 2)}\n`,
      },
    ],
    register: [
      `src/patch/index.ts: import * as ${group} from "./slots/${area}/${group}.ts"; and add ${group} to groups`,
    ],
  };
}

/** What is wrong with `<area>/<name>` for its kind, or null. */
export function badName(kind: NewKind, name: string): string | null {
  const [area = "", base = "", ...rest] = name.split("/");
  const areas = kind === "slot" ? [...AREAS, "shared"] : AREAS;
  if (!areas.includes(area) || !base || rest.length) return `name it <area>/<name>, with an area of ${areas.join(", ")}; got ${name}`;
  if (kind === "component") return PASCAL.test(base) ? null : `a component name is PascalCase, such as PromptRow; got ${base}`;
  return CAMEL.test(base) ? null : `a ${kind === "slot" ? "slot group" : "feature"} name is camelCase, such as promptRow; got ${base}`;
}

export async function scaffold(
  paths: Paths,
  opts: { kind: NewKind; name: string; anchor: string | null; log: (line: string) => void; modules?: () => Promise<{ set: ModuleSet; version: string }> },
): Promise<number> {
  const { kind, name, anchor, log } = opts;
  const bad = badName(kind, name);
  if (bad) {
    log(`claude-skin: ${bad}`);
    return 2;
  }
  const [area, base] = name.split("/") as [string, string];
  let plan: Plan;
  try {
    if (kind === "feature") plan = featureFiles(area, base);
    else if (kind === "component") plan = componentFiles(area, base);
    else {
      const { set, version } = await (opts.modules ?? (() => stockModules(paths)))();
      plan = slotFiles(area, base, anchor as string, cutFixture(set, anchor as string), version);
    }
  } catch (e) {
    log(`claude-skin: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  const taken = plan.files.filter((f) => fs.existsSync(path.join(paths.repo, f.path)));
  if (taken.length > 0) {
    log(`claude-skin: ${taken.map((f) => f.path).join(", ")} already exists; nothing written`);
    return 1;
  }
  for (const f of plan.files) {
    const to = path.join(paths.repo, f.path);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, f.text);
    log(`created ${f.path}`);
  }
  for (const line of plan.register) log(`register in ${line}`);
  return 0;
}

/** The stock modules apply would patch, and the version they come from. */
export async function stockModules(paths: Paths): Promise<{ set: ModuleSet; version: string }> {
  const { extractModules } = await import("../patch/engine.ts");
  const source = fs.existsSync(paths.baseBin) ? paths.baseBin : paths.binary;
  const set = await extractModules(source, paths.tweakccDist);
  const version = /(\d+\.\d+\.\d+)/.exec(fs.realpathSync(paths.binary))?.[1] ?? "the installed version";
  return { set, version };
}
