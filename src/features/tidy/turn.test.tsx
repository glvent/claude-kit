import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { resetHost } from "../../host/testing.tsx";
import { glyph } from "../../tokens/glyph.ts";
import type { RenderInput } from "../feature.ts";
import { duration, NoSpinner, TurnLine, tidyDuration, tidySpinner } from "./turn.tsx";

const stock = () => <Text>stock</Text>;
const input = <P,>(component: string, props: P, surface = "terminal"): RenderInput<P> => ({ surface, component, requestId: "r", props });

beforeEach(resetHost);

describe("duration", () => {
  it("formats durations like the engine", () => {
    expect(duration(24_000)).toBe("24s");
    expect(duration(100_000)).toBe("1m 40s");
    expect(duration(3_725_000)).toBe("1h 2m 5s");
  });
});

describe("TurnLine", () => {
  const line = (props: { durationMs: number; isExpanded?: boolean; waitingFor?: unknown }) =>
    render(<TurnLine input={input("TurnDuration", props)} props={props} stock={stock} />).lastFrame();

  it("draws only Thought for and the duration", () => {
    expect(line({ durationMs: 24_000 })).toBe(`\n${glyph.thought} Thought for 24s`);
  });

  it("keeps the engine's line in ctrl+o and while waiting on agents", () => {
    expect(line({ durationMs: 24_000, isExpanded: true })).toBe("stock");
    expect(line({ durationMs: 24_000, waitingFor: { kind: "agents" } })).toBe("stock");
  });
});

describe("NoSpinner", () => {
  it("draws nothing on the terminal, stock elsewhere", () => {
    expect(render(<NoSpinner input={input("Spinner", {})} props={{}} stock={stock} />).lastFrame()).toBe("");
    expect(render(<NoSpinner input={input("Spinner", {}, "web")} props={{}} stock={stock} />).lastFrame()).toBe("stock");
  });
});

describe("features", () => {
  it("fill the render slots", () => {
    expect(Object.keys(tidySpinner().fill ?? {})).toEqual(["render.Spinner"]);
    expect(Object.keys(tidyDuration().fill ?? {})).toEqual(["render.TurnDuration"]);
  });
});
