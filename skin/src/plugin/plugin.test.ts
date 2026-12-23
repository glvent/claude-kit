import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePaths } from "../paths.ts";
import { optionsFor, plugin, pluginChanged } from "./build.ts";
import { recent } from "./recent.ts";
import { compileRules, highlights, pairEdit, type Edit } from "./input.ts";
import { latestInstalled } from "./launch.ts";
import { widthOf } from "../text/cells.ts";
import { color } from "../tokens/color.ts";

const dirs: string[] = [];
function temp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tweakcc-hook-test-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { force: true, recursive: true });
});

function typing(text: string, cursor: number, inputText: string): Edit {
  return { text, cursor, start: cursor, end: cursor, inputText, key: { key: inputText } };
}

describe("Claude plugin edits", () => {
  it.each(["()", "[]", "{}", "''", '""', "``"])("inserts, advances and deletes %s", (pair) => {
    expect(pairEdit(typing("", 0, pair[0]!))).toEqual({ inputText: pair, end: 0, advance: -1 });
    expect(pairEdit(typing(pair, 1, pair[1]!))).toEqual({ inputText: pair[1], end: 2, advance: 0 });
    expect(pairEdit({ ...typing(pair, 1, ""), key: { key: "Backspace" }, start: 0 })).toEqual({
      inputText: "",
      end: 2,
      advance: 0,
    });
  });

  it("leaves pasted text, apostrophes, shortcuts and words unchanged", () => {
    for (const event of [
      typing("won", 3, "'"),
      typing("猫", 0, "["),
      typing("", 0, "([{"),
      { ...typing("", 0, "{"), key: undefined },
      { ...typing("", 0, "["), key: { key: "[", ctrl: true } },
    ])
      expect(pairEdit(event)).toBeUndefined();
  });

  it("matches each command without changing offsets or painting disabled rules", () => {
    const rules = compileRules([
      { regex: "/[a-z]+", styling: ["bold"] },
      { regex: "x", enabled: false },
    ]);
    expect(highlights("/a x /b", rules)).toEqual([
      { start: 0, end: 2, bold: true },
      { start: 5, end: 7, bold: true },
    ]);
  });
});

describe("Claude plugin installation", () => {
  it("seeds the plugin fold preference from the existing native store", () => {
    const paths = resolvePaths({ TWEAKCC_CONFIG_DIR: temp() });
    fs.mkdirSync(paths.home);
    const file = path.join(paths.home, "store.json");
    fs.writeFileSync(file, JSON.stringify({ isFoldedByDefault: false }));
    expect(optionsFor(paths).foldPrompts).toBe(false);
    fs.writeFileSync(file, "{");
    expect(optionsFor(paths).foldPrompts).toBe(true);
  });

  it("chooses the highest executable release, including app bundle links", () => {
    const dir = temp();
    fs.writeFileSync(path.join(dir, "2.1.9"), "", { mode: 0o700 });
    fs.symlinkSync("2.1.9", path.join(dir, "2.1.100"));
    fs.symlinkSync("missing", path.join(dir, "2.1.200"));
    fs.writeFileSync(path.join(dir, "2.1.300"), "", { mode: 0o600 });
    fs.mkdirSync(path.join(dir, "2.1.400"));
    expect(latestInstalled(dir)).toBe(path.join(dir, "2.1.100"));
  });

  it("bundles only visual settings and leaves Claude's registration syntax intact", async () => {
    const dir = temp();
    const paths = resolvePaths({ TWEAKCC_CONFIG_DIR: dir });
    fs.writeFileSync(
      paths.tweakccConfig,
      JSON.stringify({
        skin: { disabledFeatures: ["tidySpinner", "header"] },
        settings: {
          misc: { autoClosePairs: true },
          themes: [{ id: "dark", colors: { bashMessageBackgroundColor: "rgb(65, 60, 65)", other: "not-for-hooks" } }],
          private: "not-for-hooks",
        },
      }),
    );
    const opts = optionsFor(paths);
    const root = await plugin(paths, path.join(dir, "plugin"), opts);
    const entry = path.join(root, "hooks/register.js");
    const code = fs.readFileSync(entry, "utf8");
    expect(opts.panelColors).toEqual({ dark: "rgb(65, 60, 65)" });
    for (const file of [entry, path.join(root, "hooks/highlight.mjs")])
      expect(fs.statSync(file).size).toBeLessThanOrEqual(1024 * 1024);
    expect(code).toMatch(/function register\(on\d*\)/);
    expect(code).not.toMatch(/not-for-hooks|node:fs|process\.env/);
    const { register } = await import(/* @vite-ignore */ pathToFileURL(entry).href);
    const on = vi.fn();
    register(on);
    const components = on.mock.calls.filter(([event]) => event === "ui.render").map(([, matcher]) => matcher.component);
    expect(components).toContain("CodeBlock");
    expect(components).not.toContain("Spinner");
    expect(components).not.toContain("Welcome");
    const edit = on.mock.calls.find(([event]) => event === "prompt.edit")![1];
    const next = vi.fn(async (e: Edit) => ({ text: e.inputText, cursor: e.inputText.length }));
    expect(await edit({}, typing("", 0, "("), next)).toMatchObject({ text: "()", cursor: 1 });
    expect(await edit({}, typing("", 0, "("), async () => ({ text: "other mod", cursor: 2 }))).toMatchObject({
      text: "other mod",
      cursor: 2,
    });
    const tools = on.mock.calls.find(([, matcher]) => matcher.component === "ToolGroup")![2];
    const stock = vi.fn(() => "stock");
    for (const props of [
      { isCallsOnly: false },
      { isExpanded: true, isCallsOnly: true },
      { isCallsOnly: true, calls: [{ isErrored: true }] },
    ])
      expect(await tools({}, { props }, stock)).toBe("stock");
  });
});

// Run the exact bundled registration against a minimal terminal. Constructor
// props stay inspectable, so tests can press controls and redraw the same site.
async function terminal(disabledFeatures: string[] = []) {
  const dir = temp();
  const paths = resolvePaths({ TWEAKCC_CONFIG_DIR: dir });
  fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ skin: { disabledFeatures } }));
  const root = await plugin(paths, path.join(dir, "plugin"));
  const { register } = await import(/* @vite-ignore */ pathToFileURL(path.join(root, "hooks/register.js")).href);
  const on = vi.fn();
  register(on);
  const elements = Object.fromEntries(
    ["Box", "Text", "Code", "Button", "Input", "Markdown", "Image", "Link"].map((type) => [
      type,
      (props: Record<string, unknown>) => ({ type, ...props }),
    ]),
  );
  const host = {
    ui: { resolve: () => elements, invalidate: vi.fn(), open: vi.fn(), toast: vi.fn() },
    session: { info: async () => ({ transcriptPath: "/project/current.jsonl" }), id: async () => "current" },
    process: { run: vi.fn() },
    clock: { now: async () => 1000, after: vi.fn((_ms: number, task: () => void) => task()) },
    command: { run: vi.fn(async () => ({ text: "" })), list: vi.fn() },
    state: { set: vi.fn(async () => undefined) },
    env: { get: async () => "main" },
    fs: { stat: vi.fn(), read: vi.fn(), list: vi.fn() },
    store: { set: vi.fn(async () => undefined) },
    prompt: { read: vi.fn(async () => ({ text: "hello", cursor: 5 })), paint: vi.fn(), fill: vi.fn() },
  };
  const stock = vi.fn((): unknown => "stock");
  function dispatch(event: string, match: string, props: object) {
    const entry = on.mock.calls.find(
      ([key, matcher]) => key === event && (!match || [matcher.component, matcher.command, matcher.key].flat().includes(match)),
    )!;
    return entry.at(-1)(host, props, stock);
  }
  function draw(component: string, props: object, requestId = "one", columns = 96) {
    return dispatch("ui.render", component, { requestId, props, viewport: { columns, rows: 30, isFullscreen: true } });
  }
  return { draw, dispatch, host, stock, on };
}

describe("expanded suggestions", () => {
  async function setup() {
    const { host, draw, dispatch, stock } = await terminal();
    const rows = (props = {}) => draw("AbovePrompt", { bodyColumns: 48, maxRows: 12, ...props });
    rows();
    const key = (key: string) => dispatch("ui.key", key, { component: "Prompt", key });
    const type = (text: string, cursor = text.length) => {
      const box = { text, cursor };
      host.prompt.read.mockResolvedValue(box);
      stock.mockReturnValueOnce({ suggestions: [] });
      return dispatch("prompt.autocomplete", "", box);
    };
    host.command.list.mockResolvedValue([
      { name: "__internal", description: "" },
      { name: "abandoned", description: "(removed) legacy" },
      ...Array.from({ length: 12 }, (_, i) => ({
        name: "build" + String(i).padStart(2, "0"),
        description: "Test\n" + "界".repeat(50),
      })),
    ]);
    return { host, rows, key, type, stock, dispatch, draw };
  }

  it("fits eight single-line commands and scrolls the selection in shorter bands", async () => {
    const { host, rows, key, type } = await setup();
    expect(await type("//")).toEqual({ suggestions: [] });
    const buttons = rows().children;
    expect(buttons).toHaveLength(8);
    for (const button of buttons) {
      const line = button.children.children.map((node: { children: string }) => node.children).join("");
      expect(line).not.toContain("\n");
      expect(line).toContain("…");
      expect(widthOf(line)).toBeLessThanOrEqual(48);
    }
    expect(JSON.stringify(buttons[0])).toContain("/build00");
    await key("up");
    const short = rows({ maxRows: 2 }).children;
    expect(short).toHaveLength(2);
    expect(JSON.stringify(short[1])).toContain("/build11");
    await key("return");
    expect(host.prompt.fill).toHaveBeenCalledWith({ text: "/build11 ", cursor: 9 });
    expect(host.command.run).not.toHaveBeenCalled();
    expect(rows()).toBe("stock");
  });

  it("expands an existing token only by shortcut and keeps the suffix and cursor", async () => {
    const { host, rows, key, type, stock } = await setup();
    await type("/build0 later", 7);
    expect(host.command.list).not.toHaveBeenCalled();
    await key("ctrl+x s");
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ action: "autocomplete:dismiss" }));
    expect(rows().children).toHaveLength(8);
    await key("down");
    await key("tab");
    expect(host.prompt.fill).toHaveBeenCalledWith({ text: "/build01 later", cursor: 8 });
  });

  it("inserts a quoted relative file by click without touching adjacent text", async () => {
    const { host, rows, type } = await setup();
    host.fs.list.mockResolvedValue([
      { kind: "file", name: "file name.ts" },
      { kind: "other", name: "file-link", isLink: true },
      { kind: "file", name: "file\ntext" },
      { kind: "file", name: ".file" },
    ]);
    const draft = "Read @@src/fi then explain";
    await type(draft, draft.indexOf(" then"));
    expect(host.fs.list).toHaveBeenCalledWith("src/");
    expect(rows().children).toHaveLength(1);
    await rows().children[0].onPress();
    const prefix = 'Read @"src/file name.ts"';
    expect(host.prompt.fill).toHaveBeenCalledWith({ text: prefix + " then explain", cursor: prefix.length });
    expect(host.fs.read).not.toHaveBeenCalled();
  });

  it("drops pending and stale choices after edits, Escape, panel collapse and surveys", async () => {
    const { host, rows, type, key, draw, dispatch, stock } = await setup();
    const slow = Promise.withResolvers<{ name: string; description: string }[]>();
    host.command.list.mockReturnValueOnce(slow.promise);
    const pending = type("//old");
    await vi.waitFor(() => expect(host.command.list).toHaveBeenCalledOnce());
    await type("//build");
    const old = rows().children[0];
    slow.resolve([{ name: "old", description: "" }]);
    await pending;
    expect(JSON.stringify(rows())).toContain("build00");
    await key("escape");
    await old.onPress();
    expect(rows()).toBe("stock");
    await type("//build");
    rows();
    draw("AbovePromptList", { rows: [{ plugin: "tweakcc-skin" }] });
    await key("ctrl+x g");
    expect(await key("tab")).toBe("stock");
    draw("AbovePromptList", { rows: [] });
    for (const props of [{ hasSurvey: true }, { isCollapsed: true }, { view: { agentId: "other" } }]) {
      rows();
      await type("//build");
      rows();
      expect(rows(props)).toBe("stock");
      expect(await key("return")).toBe("stock");
    }
    rows();
    await type("//build");
    rows();
    host.prompt.read.mockResolvedValue({ text: "changed", cursor: 7 });
    expect(await key("tab")).toBe("stock");
    stock.mockReturnValueOnce({ suggestions: [{ text: "another plugin" }] });
    expect(await dispatch("prompt.autocomplete", "", { text: "//", cursor: 2 })).toEqual({
      suggestions: [{ text: "another plugin" }],
    });
    expect(rows()).toBe("stock");
    expect(host.prompt.fill).not.toHaveBeenCalled();
  });

  it("leaves unrelated drafts, paths outside the project and disabled hooks alone", async () => {
    const { host, type, rows } = await setup();
    for (const input of ["// test", "See //url", "example@@foo", "@@../", "@@src/../", "@@/etc/", "//a\n@@file"]) {
      await type(input);
      expect(rows()).toBe("stock");
    }
    expect(host.fs.list).not.toHaveBeenCalled();
    expect(host.command.list).not.toHaveBeenCalled();
    const { on } = await terminal(["suggestions"]);
    expect(on.mock.calls.some(([event, match]) => event === "prompt.autocomplete" || match.key === "ctrl+x s")).toBe(false);
  });

  it("keeps a failed double-prefix search in the editor until dismissed", async () => {
    const { host, rows, type, key } = await setup();
    host.fs.list.mockRejectedValue(new Error("directory missing"));
    await type("@@missing/file");
    expect(rows().children).toContain("No matching files");
    expect(await key("return")).toEqual({});
    expect(host.prompt.fill).not.toHaveBeenCalled();
    await key("escape");
    expect(await key("return")).toBe("stock");
  });
});

describe("plugin terminal rendering", () => {
  it("filters artifact segments and their separators only in the hint row", async () => {
    const { draw, stock } = await terminal();
    for (const hint of ["⧉ Budget · ? for shortcuts", "? for shortcuts · 2 artifacts", "artifact Chart · ? for shortcuts"]) {
      draw("PromptHint", { hint });
      expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { hint: "? for shortcuts" } }));
    }
    draw("PromptHint", { hint: "Left · ⧉ Budget · Right" });
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { hint: "Left • Right" } }));
    expect(draw("PromptHint", { hint: "⧉ 3" })).toEqual({ type: "Box" });
    const hint = "Failed to open 2 artifacts";
    draw("PromptHint", { hint });
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { hint } }));
  });

  it("toggles the settled panel rows with Ctrl+X G and leaves surveys and native collapse alone", async () => {
    const { draw, dispatch, stock, host } = await terminal();
    const rows = [{ plugin: "alpha" }, { plugin: "beta" }];
    const toggle = () => dispatch("ui.key", "ctrl+x g", { component: "Prompt", key: "ctrl+x g" });
    const panel = (props = {}) => draw("AbovePromptList", { rows, ...props });
    expect(toggle()).toBe("stock");
    panel();
    expect(toggle()).toEqual({});
    expect(host.ui.invalidate).toHaveBeenCalledWith("ui.render");
    panel();
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { rows: [] } }));
    for (const state of [{ hasSurvey: true }, { isCollapsed: true }]) {
      panel(state);
      expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { rows, ...state } }));
      expect(toggle()).toBe("stock");
    }
    panel();
    toggle();
    panel();
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { rows } }));
  });

  it("deduplicates confirmed image labels without changing the prompt or unrelated rows", async () => {
    const { draw, dispatch, stock } = await terminal();
    const origin = { kind: "composer" };
    const id = "e64ff14c-495f-49f4-91e3-000000000000";
    const text = "[Image #2] [Image #3] Compare these";
    const stored = {
      uuid: "e64ff14c-495f-49f4-91e3-ecae1680a475",
      message: { type: "user", content: [{ type: "text", text }, { type: "image" }, { type: "image" }] },
    };
    stock.mockReturnValueOnce(stored);
    expect(await dispatch("session.append", "", { origin })).toBe(stored);
    const render = (value: string) => draw("UserMessage", { text: value, origin }, id);
    const tree = JSON.stringify(render(text));
    expect(tree).toContain("Compare these");
    expect(tree).not.toContain("[Image");
    expect(stored.message.content[0]?.text).toBe(text);
    expect(render("[Image #2] [Image #3]")).toEqual({ type: "Box" });
    expect(render("Compare [Image #2] against [Image #3]")).toBe("stock");
    expect(render("[Image #3]")).toBe("stock");
    expect(render("[Image #3] [Image #3]")).toBe("stock");
    expect(draw("UserMessage", { text, origin }, "another")).toBe("stock");
    expect(draw("UserMessage", { text, origin, isExpanded: true }, id)).toBe("stock");
    expect(draw("UserMessage", { text, origin: { kind: "bridge" } }, id)).toBe("stock");
    await dispatch("classic.SessionStart", "", { source: "resume" });
    expect(render(text)).toBe("stock");
  });

  it("honors independent opt-outs for the panel, image rows and artifacts", async () => {
    const { draw, stock, on } = await terminal(["panelMarker", "imageRow", "artifactsPill"]);
    expect(
      on.mock.calls.some(
        ([key, matcher]) => key === "session.append" || matcher.component === "AbovePromptList" || matcher.key === "ctrl+x g",
      ),
    ).toBe(false);
    const hint = "⧉ Budget";
    draw("PromptHint", { hint });
    expect(stock).toHaveBeenCalledWith(expect.objectContaining({ props: { hint } }));
  });

  it("keeps command labels valid without duplicating the host description", async () => {
    const { draw } = await terminal();
    expect(draw("CommandRow", { name: "help", description: "Open help" })).toEqual({
      type: "Text",
      bold: true,
      color: "#ff9e64",
      children: "/help",
    });
  });

  it("follows a rename and yields the footer to real labels and narrow windows", async () => {
    const { draw, dispatch } = await terminal();
    const welcome = { isLive: true, cwd: "/tmp/project" };
    await draw("Welcome", welcome);
    await dispatch("command.run", "rename", { args: "Science" });
    expect(JSON.stringify(await draw("Welcome", welcome))).toContain("Science");
    const prompt = { text: "hi", origin: { kind: "composer" }, onScreen: null };
    draw("UserMessage", prompt, "placeholder:1");
    expect(draw("SessionMode", { modes: [] })).toBe("stock");
    draw("UserMessage", prompt);
    expect(JSON.stringify(draw("SessionMode", { modes: [] }))).toContain("Science");
    expect(draw("SessionMode", { modes: ["memory paused"] })).toBe("stock");
    expect(draw("SessionMode", { modes: [] }, "mode", 45)).toBe("stock");
    draw("UserMessage", { ...prompt, onScreen: { first: 0 } });
    expect(draw("SessionMode", { modes: [] })).toBe("stock");
  });

  it("paints a mode change without inserting or editing text", async () => {
    const { dispatch, host } = await terminal();
    await dispatch("state.set", "mode", { value: "plan" });
    expect(host.prompt.paint).toHaveBeenCalledWith({
      text: "hello",
      decorations: [expect.objectContaining({ start: 0, end: 0, virtualText: expect.any(String) })],
    });
  });

  it("renders inline colors, headings, code kinds and links", async () => {
    const { draw } = await terminal();
    const text = "## Result\n\n- **Done** with `git status --short`\n- rgb(255, 0, 4) and #123\n\n[Docs](https://example.org)";
    const tree = JSON.stringify(draw("AssistantMessage", { text, isFirstOfReply: true }));
    expect(tree).toContain('"bold":true');
    expect(tree).toContain("#e0af68");
    expect(tree).toContain('"backgroundColor":"rgb(255,0,4)"');
    expect(tree).not.toContain("rgb(17,34,51)");
    expect(tree).toContain('"type":"Link"');
    expect(tree.split("https://example.org")).toHaveLength(2);
  });

  it("keeps reference links, nested tasks, formatted tables and adjacent fences styled independently", async () => {
    const { draw } = await terminal();
    const text = [
      "> **See** [project docs][id] and `Widget`",
      "- Checks\n  - [x] Passed\n  - [ ] Waiting",
      "1. First\n\n2. Second",
      "- [x] Loose\n\n- [ ] Pending",
      "| **Mode** | Color |\n| :--- | ---: |\n| *Warm* | `#123` |",
      "<details>Native HTML</details>",
      "~~~rust\nfn main() { let x = 42; }\n~~~",
      "[id]: https://example.org/docs",
    ].join("\n\n");
    const tree = JSON.stringify(draw("AssistantMessage", { text, isFirstOfReply: true }));
    expect(tree.match(/"type":"Markdown"/g)).toHaveLength(1);
    expect(tree).toContain("<details>Native HTML</details>");
    expect(tree.match(/\[x\]/g)).toHaveLength(2);
    expect(tree.match(/\[ \]/g)).toHaveLength(2);
    expect(tree).toContain('"href":"https://example.org/docs"');
    expect(tree).toContain("rgb(17,34,51)");
    expect(tree).toContain(color.codeType);
    expect(tree).toContain(color.codeKeyword);
    expect(tree).toContain(color.listMarker);
  });

  it("wraps across styles, keeps color literals together and reflows tables on resize", async () => {
    const { draw } = await terminal();
    const text = "**Start** with rgb(10, 20, 30)\n\n| Mode | Count |\n| --- | ---: |\n| production | 100 |";
    const reply = (columns: number) => JSON.stringify(draw("AssistantMessage", { text, isFirstOfReply: true }, "wrap", columns));
    expect(reply(26)).toContain("with\\n  ");
    expect(reply(26)).toContain(" rgb(10, 20, 30) ");
    expect(reply(26)).toContain('"type":"Markdown"');
    expect(reply(96)).not.toContain('"type":"Markdown"');
    expect(reply(96)).not.toContain("with\\n  ");
  });

  it("uses the native skin's scopes for additional languages, aliases and nested markup", async () => {
    const { draw } = await terminal();
    const render = (language: string, source: string) => JSON.stringify(draw("CodeBlock", { isClosed: true, language, source }));
    for (const [lang, source] of [
      ["rust", "fn main() {}"],
      ["sql", "SELECT * FROM users"],
      ["luau", "local health = 42"],
      ["tsx", "const x = <div />"],
    ] as const) {
      expect(render(lang, source)).toContain(color.codeKeyword);
    }
    const diff = render("diff", "+ new\n- old");
    expect(diff).toContain(color.codeTag);
    expect(diff).toContain(color.codeString);
    expect(render("go", "// comment")).toContain('"italic":true');
    expect(render("unknown-language", "hello")).toContain('"type":"Code"');
    const long = "const x = 1; ".repeat(700);
    draw("CodeBlock", { isClosed: true, language: "js", source: long }).children[0].children.onPress();
    expect(render("js", long)).toContain('"type":"Code"');
    expect(render("js", long)).toContain(long);
  });

  it("uses native syntax on light themes, after denied switches and when disabled", async () => {
    const { draw, dispatch, stock } = await terminal();
    const code = { isClosed: true, source: "const n = 42;", language: "js" };
    const render = () => JSON.stringify(draw("CodeBlock", code));
    stock.mockReturnValueOnce({ value: "light" });
    await dispatch("config.set", "theme", {});
    expect(render()).toContain('"type":"Code"');
    stock.mockReturnValueOnce({ deny: "locked" });
    await dispatch("config.set", "theme", {});
    expect(render()).toContain('"type":"Code"');
    stock.mockReturnValueOnce({ value: "dark" });
    await dispatch("config.set", "theme", {});
    expect(render()).toContain(color.codeKeyword);
    const disabled = await terminal(["codeTheme"]);
    expect(JSON.stringify(disabled.draw("CodeBlock", code))).toContain('"type":"Code"');
  });

  it("keeps live fences native and folds finished panels independently", async () => {
    const { draw } = await terminal();
    const code = { source: "const x = 3;\nb\nc\nd\ne\nlastLine", language: "js", isClosed: true };
    expect(draw("CodeBlock", { ...code, isClosed: false })).toBe("stock");
    const block = draw("CodeBlock", code);
    expect(JSON.stringify(block)).toContain("#bb9af7");
    expect(JSON.stringify(block)).not.toContain("lastLine");
    expect(block.children[1]).toMatchObject({ display: "none", hover: { display: "flex" }, position: "absolute" });
    block.children[0].children.onPress();
    expect(JSON.stringify(draw("CodeBlock", code))).toContain("lastLine");
    expect(JSON.stringify(draw("CodeBlock", code, "two"))).not.toContain("lastLine");
  });

  it("folds by wrapped rows and retains styling past 100 source lines", async () => {
    const { draw } = await terminal();
    const code = { isClosed: true, source: "a".repeat(100), language: "js" };
    expect(JSON.stringify(draw("CodeBlock", code, "long", 26))).toContain("1 more line");
    expect(JSON.stringify(draw("CodeBlock", code, "long", 96))).not.toContain("more line");
    const text = "~~~ts\n" + "const n = 42;\n".repeat(130) + "~~~";
    const tree = JSON.stringify(draw("AssistantMessage", { text, isFirstOfReply: true }));
    expect(tree).toContain("125 more lines");
    expect(tree).toContain(color.codeKeyword);
    expect(draw("AssistantMessage", { text: "~~~ts\nconst n = 42;" })).toBe("stock");
  });

  it("leaves errors, live work and the expanded transcript to Claude", async () => {
    const { draw } = await terminal();
    for (const reason of ["isExpanded", "isRunning", "isErrored", "isInterrupted"])
      expect(draw("ToolUse", { [reason]: true })).toBe("stock");
    expect(draw("ToolResult", { isErrored: true })).toBe("stock");
    expect(draw("CommandOutput", { isErrored: true })).toBe("stock");
    expect(draw("UserMessage", { isExpanded: true })).toBe("stock");
    expect(draw("UserMessage", { text: "[Image #3]", origin: { kind: "composer" } })).toBe("stock");
  });

  it("pages long tool groups and toggles just the clicked result", async () => {
    const { draw } = await terminal();
    const group = {
      isCallsOnly: true,
      calls: Array.from({ length: 13 }, (_, i) => ({
        tool: "Read",
        input: { file_path: "src/a" + i + ".ts" },
        output: { file: { content: "sample-" + i } },
      })),
    };
    draw("ToolGroup", group).children[0].onPress();
    const rows = draw("ToolGroup", group).children;
    expect(rows[1].label).toContain("1 earlier");
    rows[1].onPress();
    const first = draw("ToolGroup", group);
    expect(JSON.stringify(first)).toContain("src/a0.ts");
    first.children[1].onPress();
    const opened = JSON.stringify(draw("ToolGroup", group));
    expect(opened).toContain("sample-0");
    expect(opened).not.toContain("sample-1");
  });

  it("resets per-message choices when the fold command changes the default", async () => {
    const { draw, dispatch, host } = await terminal();
    const prompt = { origin: { kind: "composer" }, text: "one\ntwo\nthree\nfour\nfive\nsix" };
    const folded = draw("UserMessage", prompt);
    expect(folded.key).toBe("prompt");
    folded.children.at(-1).onPress();
    expect(JSON.stringify(draw("UserMessage", prompt))).toContain("six");
    await dispatch("command.run", "fold-prompts", { args: "all" });
    expect(JSON.stringify(draw("UserMessage", prompt))).not.toContain("six");
    expect(host.store.set).toHaveBeenCalledWith("isFoldedByDefault", true);
  });

  it("reads a PNG header only after a click on a local file", async () => {
    const { draw, host } = await terminal();
    const tree = draw("AssistantMessage", { text: "./graphic.png and https://example.org/remote.png and ../other.png" });
    const chips = tree.children[1].children.slice(1);
    expect(chips).toHaveLength(1);
    expect(host.fs.stat).not.toHaveBeenCalled();
    host.fs.stat.mockResolvedValue({ kind: "file", realPath: "/tmp/graphic.png" });
    host.fs.read.mockResolvedValue({ base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB" });
    await chips[0].onPress();
    expect(host.fs.read).toHaveBeenCalledWith("/tmp/graphic.png", { as: "bytes", length: 24 });
    expect(host.ui.open).toHaveBeenCalledWith(expect.objectContaining({ placement: "full", closeOnEscape: true }));
  });
});

describe("project resume picker", () => {
  it("samples only neighboring sessions, skips symlinks, and prefers the last saved title", () => {
    const dir = temp();
    const id = "5180334a-ff54-4215-82cf-80a116b677d5";
    const other = "0110334a-ff54-4215-82cf-80a116b677d5";
    const current = path.join(dir, other + ".jsonl");
    const item = path.join(dir, id + ".jsonl");
    const row = (fields: object) => JSON.stringify({ sessionId: id, ...fields });
    fs.writeFileSync(
      item,
      [
        row({ type: "user", message: { content: [{ type: "text", text: "first question" }] }, gitBranch: "main" }),
        row({ type: "assistant", message: { content: "ignored ".repeat(6500) } }),
        row({ type: "custom-title", customTitle: "New\nname" }),
        row({ type: "tag", tag: "dev" }),
        row({ type: "custom-title", customTitle: "unrelated", sessionId: other }),
        "{",
      ].join("\n"),
    );
    fs.writeFileSync(current, JSON.stringify({ sessionId: other, type: "custom-title", customTitle: "current" }));
    expect(recent(current)).toEqual([{ id, title: "New name", gitBranch: "main", tag: "dev", modified: expect.any(Number) }]);
    const outside = path.join(temp(), "other.jsonl");
    fs.renameSync(item, outside);
    fs.symlinkSync(outside, item);
    expect(recent(current)).toEqual([]);
    expect(recent("")).toEqual([]);
  });

  const event = { args: "", origin: { kind: "composer" }, presentation: { isFullscreen: true, columns: 95 } };
  it("hands a selected id to native resume, cancels Escape and rejects unlisted ids", async () => {
    const { host, dispatch, stock } = await terminal();
    host.process.run.mockResolvedValue({ exitCode: 0, stdout: JSON.stringify([{ id: "abc", title: "Session", modified: 100 }]) });
    for (const value of [undefined, "forged", "abc", "native"]) {
      host.ui.open.mockResolvedValueOnce({ isPlaced: true, value });
      await dispatch("command.run", "resume", event);
    }
    expect(stock.mock.calls).toEqual([[{ ...event, args: "abc" }], [event]]);
    expect(host.ui.open).toHaveBeenCalledWith(expect.objectContaining({ wait: true, closeOnEscape: true }));
  });

  it("leaves targeted, remote and narrow requests alone and falls back on failure", async () => {
    const { host, dispatch } = await terminal();
    for (const overrides of [
      { args: "foo" },
      { origin: { kind: "plugin" } },
      { presentation: { isFullscreen: true, columns: 35 } },
    ]) {
      expect(await dispatch("command.run", "resume", { ...event, ...overrides })).toBe("stock");
    }
    expect(host.process.run).not.toHaveBeenCalled();
    host.process.run.mockRejectedValueOnce(new Error("timeout"));
    expect(await dispatch("command.run", "resume", event)).toBe("stock");
    expect(host.ui.open).not.toHaveBeenCalled();
  });
});

describe("plugin reload", () => {
  it("detects changed drawing options without writing the current plugin", async () => {
    const paths = resolvePaths({ TWEAKCC_CONFIG_DIR: temp() });
    const dir = await plugin(paths, path.join(paths.home, "plugin"));
    const entry = path.join(dir, "hooks/register.js");
    const original = fs.readFileSync(entry, "utf8");
    expect(await pluginChanged(paths)).toBe(false);
    fs.unlinkSync(path.join(dir, "hooks/highlight.mjs"));
    expect(await pluginChanged(paths)).toBe(true);
    await plugin(paths, dir);
    expect(await pluginChanged(paths)).toBe(false);
    fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ settings: { misc: { autoClosePairs: true } } }));
    expect(await pluginChanged(paths)).toBe(true);
    expect(fs.readFileSync(entry, "utf8")).toBe(original);
    await plugin(paths, dir);
    expect(await pluginChanged(paths)).toBe(false);
  });

  it("moves only the exact reload link and preserves the remaining ANSI status line", async () => {
    const { draw, host, stock } = await terminal();
    const status = "\x1b[34mOpus\x1b[0m";
    const link = "\x1b]8;;claude-skin://command/reload\x1b\\\x1b[33mreload\x1b[0m\x1b]8;;\x1b\\";
    for (const text of [
      "claude-skin://command/reload",
      link.replace("reload", "exit"),
      link.replace("reload", "reload?x"),
      null,
    ]) {
      draw("StatusLine", { text });
      expect(draw("AbovePrompt", {})).toBe("stock");
    }
    draw("StatusLine", { text: link, isManaged: true });
    expect(draw("AbovePrompt", {})).toBe("stock");
    draw("StatusLine", { text: status + " · " + link });
    expect(stock).toHaveBeenLastCalledWith(expect.objectContaining({ props: { text: status } }));
    expect(host.process.run).not.toHaveBeenCalled();
    host.process.run.mockResolvedValue({ exitCode: 0 });
    await draw("AbovePrompt", {}).onPress();
    await vi.waitFor(() => expect(host.command.run).toHaveBeenCalledWith({ command: "reload-plugins", args: "" }));
    draw("StatusLine", { text: status });
    expect(draw("AbovePrompt", {})).toBe("stock");
  });

  it("keeps auto settings with the other mod and never exits on a failed or successful reload", async () => {
    const { dispatch, host } = await terminal();
    expect(await dispatch("command.run", "reload", { args: "auto off" })).toBe("stock");
    expect(host.process.run).not.toHaveBeenCalled();
    host.process.run.mockResolvedValueOnce({ exitCode: 1 }).mockResolvedValueOnce({ exitCode: 0 });
    await dispatch("command.run", "reload", { args: "" });
    expect(host.ui.toast).toHaveBeenCalled();
    expect(host.command.run).not.toHaveBeenCalled();
    await dispatch("command.run", "reload", { args: "" });
    expect(host.command.run.mock.calls).toEqual([[{ command: "reload-plugins", args: "" }]]);
    expect(host.clock.after).toHaveBeenCalledTimes(1);
  });
});
