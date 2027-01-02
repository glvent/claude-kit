import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { insetMessages, isPrompt } from "./inset.ts";

// The legacy patch's prompt test on message `h`, cut from its output.
const { legacy } = JSON.parse(fs.readFileSync(new URL("../../patch/fixtures/slots/reply/inset.json", import.meta.url), "utf8")).slots.row;
const test = ((legacy as string).match(/\}\)\(!(\(h\.type==="attachment"[^]*?\)\)\)\))/) as RegExpMatchArray)[1] as string;
const old = new Function("h", `return ${test}`) as (m: object) => boolean;

const text = (t: string) => ({ type: "text", text: t });
const messages = [
  { type: "user", message: { content: "hello" } },
  { type: "user", isCompactSummary: true, message: { content: "summary" } },
  { type: "user", message: { content: [text("hi")] } },
  { type: "user", message: { content: [text("<local-command-stdout>x</local-command-stdout>")] } },
  { type: "user", message: { content: [text("  <bash-stdout>ls</bash-stdout>")] } },
  { type: "user", message: { content: [{ type: "image" }] } },
  { type: "user", message: { content: [{ type: "tool_result" }] } },
  { type: "user", message: {} },
  { type: "assistant", message: { content: [text("reply")] } },
  { type: "attachment", attachment: { type: "queued_command" } },
  { type: "attachment", attachment: { type: "file" } },
  { type: "system" },
];

describe("isPrompt", () => {
  it("is the legacy patch's prompt test", () => {
    for (const m of messages) expect(isPrompt(m)).toBe(old(m));
  });
});

describe("insetMessages", () => {
  it("insets every row but the user's own prompts", () => {
    const inset = insetMessages().value?.["message.inset"];
    expect(inset?.(0, { message: messages[0] })).toBe(0);
    expect(inset?.(0, { message: messages[8] })).toBe(2);
    expect(inset?.(0, { message: messages[3] })).toBe(2);
  });
});
