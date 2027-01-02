import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { scenes, sessions } from "./scenes.ts";
import { seedSessions, slug, transcript } from "./session.ts";

const where = { cwd: "/tmp/demo", version: "1.0.0", branch: "main" };

it("chains the rows and answers every tool call", () => {
  for (const session of sessions) {
    const rows = transcript(session, where).trim().split("\n").map((l) => JSON.parse(l));
    const chained = rows.filter((r) => r.uuid);
    chained.forEach((r, i) => expect(r.parentUuid).toBe(i ? chained[i - 1].uuid : null));
    const parts = chained.flatMap((r) => (Array.isArray(r.message?.content) ? r.message.content : []));
    const ids = (type: string, key: string) => parts.filter((p) => p.type === type).map((p) => p[key]);
    expect(ids("tool_result", "tool_use_id")).toEqual(ids("tool_use", "id"));
  }
});

it("ages each session's file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-test-"));
  try {
    seedSessions(dir, sessions, where);
    const file = path.join(dir, "projects", slug(where.cwd), `${sessions[0]!.id}.jsonl`);
    expect(Date.now() - fs.statSync(file).mtimeMs).toBeGreaterThan(3600_000);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

it("resumes only sessions that exist", () => {
  for (const s of scenes) if (s.resume) expect(sessions.map((x) => x.id)).toContain(s.resume);
});
