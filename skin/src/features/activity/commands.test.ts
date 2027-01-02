import { describe, expect, it } from "vitest";
import { CommandText } from "../../components/activity/CommandText.tsx";
import { commandGold, commandOutput } from "./commands.ts";

const show = commandOutput().gate?.["command.output"] as (stock: boolean, ctx: unknown) => boolean;
const ctx = (content: string) => ({ content, command: "model" });

describe("commandOutput", () => {
  it("hides output that has nothing on stderr", () => {
    expect(show(true, ctx("<local-command-stdout>Set model to opus</local-command-stdout>"))).toBe(false);
    expect(show(true, ctx("<local-command-stdout></local-command-stdout>"))).toBe(false);
  });

  it("shows an empty stderr element, as the legacy patch's test did", () => {
    expect(show(true, ctx("<local-command-stderr>  \n</local-command-stderr>"))).toBe(true);
  });

  it("keeps a row with an error, so a failed command still says why", () => {
    expect(show(true, ctx("<local-command-stderr>Unknown command: /src/index.ts</local-command-stderr>"))).toBe(true);
    expect(show(true, ctx("<local-command-stdout>x</local-command-stdout><local-command-stderr>\n oops</local-command-stderr>"))).toBe(
      true,
    );
  });

  it("needs no host binding", () => {
    expect(commandOutput()).toMatchObject({ name: "commandOutput", host: [] });
  });
});

describe("commandGold", () => {
  it("fills the command text slot", () => {
    expect(commandGold()).toEqual({ name: "commandGold", host: ["jsx", "jsxs", "Text"], fill: { "command.text": CommandText } });
  });
});
