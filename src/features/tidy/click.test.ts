import { describe, expect, it, vi } from "vitest";
import { claim } from "./click.ts";

describe("claim", () => {
  it("stops the click at the box and runs the handler", () => {
    const handler = vi.fn();
    const event = { endClickChain: vi.fn(), stopImmediatePropagation: vi.fn() };
    claim(handler)(event);
    expect(event.endClickChain).toHaveBeenCalledOnce();
    expect(event.stopImmediatePropagation).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledOnce();
  });

  it("runs the handler for a click with no event", () => {
    const handler = vi.fn();
    claim(handler)();
    expect(handler).toHaveBeenCalledOnce();
  });
});
