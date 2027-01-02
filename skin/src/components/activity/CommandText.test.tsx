import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { lastTree, resetHost } from "../../host/testing.tsx";
import { CommandText, commandName } from "./CommandText.tsx";

// What the stock row draws: the text in the `text` color.
const stock = (text: string) => () => <Text color="text">{text}</Text>;
const mount = (text: string) => render(<CommandText text={text} stock={stock(text)} />);

beforeEach(resetHost);

describe("commandName", () => {
  it("is the first word of a slash command", () => {
    expect(commandName("/resume foo bar")).toBe("/resume");
    expect(commandName("/model")).toBe("/model");
    expect(commandName("/plugin:skill x")).toBe("/plugin:skill");
  });

  it("is undefined for paths and plain text", () => {
    expect(commandName("/src/index.ts")).toBeUndefined();
    expect(commandName("/Users/me/a.txt")).toBeUndefined();
    expect(commandName("/notes.md please")).toBeUndefined();
    expect(commandName("hello /model")).toBeUndefined();
  });
});

describe("CommandText", () => {
  it("draws the name in gold and bold inside the stock text color, as the legacy patch did", () => {
    const app = mount("/model opus");
    expect(app.lastFrame()).toBe("/model opus");
    // Legacy: jsxs(Text,{color:"text",children:[jsx(Text,{color:"rgb(255,158,100)",bold:!0,children:name}),rest]}).
    expect(lastTree()).toEqual([
      { type: "Text", depth: 0, props: { color: "text" } },
      { type: "Text", depth: 1, props: { color: "#ff9e64", bold: true }, text: "/model" },
    ]);
  });

  it("draws the stock text for a path", () => {
    const app = mount("/src/index.ts");
    expect(app.lastFrame()).toBe("/src/index.ts");
    expect(lastTree()).toEqual([{ type: "Text", depth: 0, props: { color: "text" }, text: "/src/index.ts" }]);
  });
});
