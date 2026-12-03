import { describe, expect, it } from "vitest";
import { echoedCommand, showCommandRow, tidyCommands } from "./commands.ts";

const row = (name: string, args = "") => `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>\n<command-args>${args}</command-args>`;

describe("tidyCommands", () => {
  it("reads the echoed command", () => {
    expect(echoedCommand(row("model", "opus"))).toBe("model");
    expect(echoedCommand("plain text")).toBeUndefined();
  });

  it("hides the row of a quiet command only", () => {
    expect(showCommandRow(true, { text: row("model", "opus") })).toBe(false);
    expect(showCommandRow(true, { text: row("reload-plugins") })).toBe(false);
    expect(showCommandRow(true, { text: row("compact") })).toBe(true);
    expect(showCommandRow(true, { text: row("review") })).toBe(true);
    expect(showCommandRow(true, { text: "plain text" })).toBe(true);
  });

  it("keeps a row stock already hides hidden", () => {
    expect(showCommandRow(false, { text: row("review") })).toBe(false);
  });

  it("gates command.row", () => {
    const gate = tidyCommands().gate?.["command.row"];
    expect(gate?.(true, { text: row("clear") })).toBe(false);
  });
});
