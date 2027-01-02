import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { resetHost } from "../../host/testing.tsx";
import { glyph } from "../../tokens/glyph.ts";
import { TaskNotice, taskIcon, taskParts } from "./TaskNotice.tsx";

const stock = () => <Text>stock</Text>;
const row = (summary: string, color = "success", duration: string | null = "6m 42s", note: string | null = null) =>
  render(<TaskNotice summary={summary} color={color} duration={duration} note={note} stock={stock} />).lastFrame();

beforeEach(resetHost);

describe("taskParts", () => {
  it("cuts a summary into kind, description and outcome", () => {
    expect(taskParts('Agent "Rebuild smart-select module" finished')).toEqual({
      kind: "Agent",
      description: "Rebuild smart-select module",
      outcome: "finished",
    });
    expect(taskParts('Background agent "Fix tests" was stopped')).toEqual({ kind: "Agent", description: "Fix tests", outcome: "was stopped" });
    expect(taskParts('Monitor "logs"')).toEqual({ kind: "Monitor", description: "logs", outcome: "" });
  });

  it("gives nothing for a summary with no quoted description", () => {
    expect(taskParts("Task finished")).toBeUndefined();
  });
});

describe("taskIcon", () => {
  it("shares the tool's icon", () => {
    expect(taskIcon("Agent")).toBe(glyph.tool.Agent);
    expect(taskIcon("Command")).toBe(glyph.tool.Bash);
    expect(taskIcon("Monitor")).toBe(glyph.toolOther);
  });
});

describe("TaskNotice", () => {
  it("draws the task as a tool row", () => {
    expect(row('Agent "Rebuild smart-select module" finished')).toBe(
      `${glyph.tool.Agent} Agent  Rebuild smart-select module ${glyph.metaSeparator} finished ${glyph.metaSeparator} 6m 42s`,
    );
  });

  it("leaves out a missing duration and keeps the delivery note", () => {
    expect(row('Agent "x" finished', "success", null, " · delivered")).toBe(
      `${glyph.tool.Agent} Agent  x ${glyph.metaSeparator} finished · delivered`,
    );
  });

  it("gives the stock row back for a summary it cannot cut", () => {
    expect(row("Task finished")).toBe("stock");
  });
});
