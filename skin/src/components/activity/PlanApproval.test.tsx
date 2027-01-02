import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { lastTree, resetHost } from "../../host/testing.tsx";
import { color } from "../../tokens/color.ts";
import { PlanBody, PlanChoice, type PlanRow } from "./PlanApproval.tsx";

beforeEach(resetHost);

const row: PlanRow = { icon: "x", label: "Approve", indent: 4 };
const stock = () => <Text>stock</Text>;
const fills = () => lastTree().map((node) => (node.props as { backgroundColor?: string }).backgroundColor);
const colors = () => lastTree().map((node) => (node.props as { color?: string }).color);

describe("PlanBody", () => {
  it("sets the title into the top border and leaves the bottom open for the choices", () => {
    const lines = (render(<PlanBody marginTop={0} stock={stock} />).lastFrame() ?? "").split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(" Plan ");
    expect(lines[1]).toContain("stock");
  });
});

describe("PlanChoice", () => {
  it("fills only the chosen row", () => {
    const app = render(<PlanChoice row={row} isFocused stock={stock} />);
    expect(app.lastFrame()).toContain("Approve");
    expect(fills()).toContain(color.planChoiceFill);
    resetHost();
    render(<PlanChoice row={row} isFocused={false} stock={stock} />);
    expect(fills()).not.toContain(color.planChoiceFill);
  });

  it("warns with the icon of a chosen row that skips permissions", () => {
    render(<PlanChoice row={{ ...row, danger: true }} isFocused stock={stock} />);
    expect(colors()).toContain(color.planChoiceDanger);
  });

  it("draws the field of an input, and the hint once it has text", () => {
    const input = { ...row, label: "", input: true, hint: "send it" };
    const draw = (rowValue: string) =>
      render(
        <PlanChoice row={input} rowValue={rowValue} isFocused stock={stock}>
          <Text>field</Text>
        </PlanChoice>,
      ).lastFrame();
    expect(draw("")).toContain("field");
    expect(draw("")).not.toContain("send it");
    expect(draw("more")).toContain("send it");
  });
});
