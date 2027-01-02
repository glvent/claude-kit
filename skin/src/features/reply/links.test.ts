import { beforeEach, describe, expect, it } from "vitest";
import { fake, resetHost } from "../../host/testing.tsx";
import { commandLinks, commandOf } from "./links.ts";

describe("commandOf", () => {
  it("names a listed command only", () => {
    expect(commandOf("claude-skin://command/reload", ["reload"])).toBe("reload");
    expect(commandOf("claude-skin://command/clear", ["reload"])).toBeUndefined();
    expect(commandOf("https://example.com", ["reload"])).toBeUndefined();
    expect(commandOf(undefined, ["reload"])).toBeUndefined();
  });
});

describe("commandLinks", () => {
  beforeEach(resetHost);
  const f = commandLinks();
  const opener = f.value?.["link.opener"] as (stock: unknown, ctx: unknown) => unknown;
  const underline = f.value?.["link.underline"] as (stock: unknown, ctx: unknown) => unknown;

  it("runs the command a link names when clicked", () => {
    const open = opener(undefined, { url: "claude-skin://command/reload" }) as () => void;
    expect(fake.commands).toEqual([]);
    open();
    expect(fake.commands).toEqual(["/reload"]);
  });

  it("keeps the stock opener for other links", () => {
    const stock = () => {};
    expect(opener(stock, { url: "file:///a" })).toBe(stock);
    expect(opener(undefined, { url: "claude-skin://command/clear" })).toBeUndefined();
  });

  it("curls the hover underline of command links only", () => {
    expect(underline("single", { link: "claude-skin://command/reload" })).toBe("curly");
    expect(underline("single", { link: "https://a" })).toBe("single");
  });
});
