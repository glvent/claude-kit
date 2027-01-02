import { render } from "ink-testing-library";
import { beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { lastTree, resetHost } from "../../host/testing.tsx";
import { CodePanel } from "./CodePanel.tsx";

beforeEach(resetHost);

describe("CodePanel", () => {
  it("draws the stock text on the code panel background, padded a column each side", () => {
    const app = render(<CodePanel stock={() => <Text>ls -la</Text>} />);
    expect(app.lastFrame()?.trimEnd()).toBe(" ls -la");
    expect(lastTree()[0]).toEqual({
      type: "Box",
      depth: 0,
      props: { alignSelf: "flex-start", backgroundColor: "bashMessageBackgroundColor", paddingX: 1 },
    });
  });
});
