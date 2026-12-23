import xterm from "@xterm/headless";
import { afterEach, describe, expect, it } from "vitest";
import { promptFilter } from "./filter.ts";

const start = "\x1b[?2026h";
const end = "\x1b[?2026l";
const alt = "\x1b[?1049h";
const gray = "\x1b[38;2;136;136;136m";
const line = "─".repeat(80);
const title = " Polaris ─".padStart(80, "─");
const at = (n: number) => "\x1b[" + n + ";1H";

function frame(hint: string, banner = title, header = " cwd › Polaris │ main", prompt = "❯ draft") {
  return (
    start +
    gray +
    at(1) +
    header +
    at(3) +
    "● high · /effort" +
    at(14) +
    hint.padStart(78) +
    at(15) +
    banner +
    at(16) +
    prompt +
    at(17) +
    line +
    at(18) +
    "status" +
    at(16) +
    end
  );
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0)) close();
});

// A second terminal sees the real byte stream, including cursor movement.
function setup(disabled: string[] = []) {
  const filter = promptFilter(80, 20, new Set(disabled));
  const screen = new xterm.Terminal({ cols: 80, rows: 20, allowProposedApi: true });
  const row = (i: number) =>
    screen.buffer.active
      .getLine(i - 1)
      ?.translateToString(true)
      .trimEnd();
  const feed = async (data: string) => {
    const result = await filter.write(data);
    await new Promise<void>((done) => screen.write(result, done));
    return result;
  };
  cleanup.push(() => {
    filter.finish();
    screen.dispose();
  });
  return { feed, row, screen, filter };
}

describe("2.1.357 fullscreen filter", () => {
  it.each([
    "○ low · /effort",
    "◐ medium · /effort",
    "● high · /effort",
    "◉ xhigh · /effort",
    "◈ max · /effort",
    "5% until auto-compact",
    "auto-compact next",
  ])("cleans the prompt only for %s", async (hint) => {
    const { feed, row, screen } = setup();
    await feed(alt + frame(hint));
    expect(row(14)).toBe("");
    expect(row(15)).toBe(line);
    expect(row(3)).toBe("● high · /effort");
    expect(row(1)).toContain("Polaris");
    expect(row(16)).toBe("❯ draft");
    expect(row(18)).toBe("status");
    expect(screen.buffer.active.cursorX).toBe(0);
    expect(screen.buffer.active.cursorY).toBe(15);
  });

  it.each([
    "Context low (0% remaining) · /compact to free up space",
    "Error setting effort",
    "ctrl+g to edit in VS Code",
    "auto-compact next · warning",
  ])("preserves %s", async (hint) => {
    const { feed, row } = setup();
    await feed(alt + frame(hint));
    expect(row(14)?.trim()).toBe(hint);
  });

  it("filters the initial draw before sync negotiation, even when the final cursor move is split", async () => {
    const { feed, row } = setup();
    const initial = frame("◐ medium · /effort")
      .replace(start, "\x1b[H")
      .replace(at(16) + end, at(20) + "\x1b[16;3H");
    await feed(alt + initial.slice(0, -5));
    await feed(initial.slice(-5));
    expect(row(14)).toBe("");
    expect(row(15)).toBe(line);
    const leave = "\x1b[?1049l\x1b[Hnormal";
    expect(await feed(leave)).toBe(leave);
    expect(row(1)).toBe("normal");
  });

  it("restores original cells before a partial redraw and survives split frame delimiters", async () => {
    const { feed, row } = setup();
    const first = alt + frame("● high · /effort");
    await feed(first.slice(0, -3));
    await feed(first.slice(-3) + start.slice(0, 4));
    expect(row(14)).toBe("");
    await feed(start.slice(4) + "\x1b[14;63H?" + at(1) + "\x1b[K" + end);
    expect(row(14)?.trim()).toBe("? high · /effort");
    expect(row(15)).toBe(title);
  });

  it("recognizes a scrolled header in the footer and restores the banner when it leaves", async () => {
    const { feed, row } = setup();
    await feed(alt + frame("", title, "").replace("status", "status   cwd › Polaris │ main"));
    expect(row(15)).toBe(line);
    await feed(start + at(18) + "\x1b[K" + end);
    expect(row(15)).toBe(title);
  });

  it("leaves a different agent name, unrelated layouts and the primary screen alone", async () => {
    const { feed, row } = setup();
    const native = frame("● high · /effort");
    expect(await feed(native)).toBe(native);
    const dialog = alt + frame("auto-compact next", title, " cwd › Polaris", "Enter to accept");
    expect(await feed(dialog)).toBe(dialog);
    const agent = " Research ─".padStart(80, "─");
    await feed(frame("", agent));
    expect(row(15)).toBe(agent);
  });

  it("respects per-feature opt-outs and leaves unsynchronized output unchanged", async () => {
    const { feed, row } = setup(["compactNotice", "sessionBanner"]);
    const native = alt + frame("auto-compact next");
    expect(await feed(native)).toBe(native);
    expect(await feed("\x1b]0;Polaris\x07")).toBe("\x1b]0;Polaris\x07");
    await feed(frame("◐ medium · /effort"));
    expect(row(14)).toBe("");
    expect(row(15)).toBe(title);
    const other = setup(["effortHint"]);
    await other.feed(alt + frame("● high · /effort"));
    expect(other.row(14)?.trim()).toBe("● high · /effort");
    expect(other.row(15)).toBe(line);
  });
});
