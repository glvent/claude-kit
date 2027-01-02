import { describe, expect, it } from "vitest";
import { TaskNotice } from "../../components/activity/TaskNotice.tsx";
import { features } from "../../patch/slots/activity/tasks.ts";
import { taskNotice } from "./tasks.ts";

describe("taskNotice", () => {
  it("fills the slot its patch names", () => {
    const f = taskNotice();
    expect(f.name).toBe("taskNotice");
    expect(f.fill?.["task.notice"]).toBe(TaskNotice);
    expect(features.map((p) => p.name)).toContain(f.name);
  });
});
