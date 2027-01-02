// Writes a made-up session transcript in the shape Claude Code resumes from.
// The content is fixed, so two captures of one scene differ only in the look.
import fs from "node:fs";
import path from "node:path";

export type Call = {
  name: string;
  input: Record<string, unknown>;
  /** What the model reads back. */
  output: string;
  /** Claude Code's own record of the result, which draws the row. */
  result?: unknown;
  error?: boolean;
};

export type Turn = { prompt: string } | { reply: string } | { calls: Call[] } | { took: number };

export type Session = { id: string; title: string; turns: Turn[]; /** How long ago it was last used. */ agoMs?: number };

/** The folder name Claude Code files a project's sessions under. */
export const slug = (cwd: string): string => cwd.replace(/[^a-zA-Z0-9]/g, "-");

const uuid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

/** The transcript as JSON lines. `cwd` is the real path of the folder Claude Code starts in. */
export function transcript(session: Session, where: { cwd: string; version: string; branch: string }): string {
  const rows: unknown[] = [];
  // Claude Code 2.1.337 ages a session by its last row, 2.1.357 by its file.
  const start = Date.now() - (session.agoMs ?? 0) - session.turns.length * 60_000;
  let parentUuid: string | null = null;
  let n = 0;
  const add = (row: Record<string, unknown>) => {
    const id = uuid(++n);
    rows.push({
      parentUuid,
      isSidechain: false,
      ...row,
      uuid: id,
      timestamp: new Date(start + n * 1000).toISOString(),
      userType: "external",
      entrypoint: "cli",
      cwd: where.cwd,
      sessionId: session.id,
      version: where.version,
      gitBranch: where.branch,
    });
    parentUuid = id;
    return id;
  };
  const assistant = (content: unknown, stop: string) =>
    add({
      type: "assistant",
      requestId: `req_${n}`,
      message: {
        id: `msg_${n}`,
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [content],
        stop_reason: stop,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
    });
  for (const turn of session.turns) {
    if ("prompt" in turn) add({ type: "user", message: { role: "user", content: turn.prompt } });
    else if ("reply" in turn) assistant({ type: "text", text: turn.reply }, "end_turn");
    else if ("took" in turn)
      add({ type: "system", subtype: "turn_duration", durationMs: turn.took, messageCount: n, isMeta: false });
    else
      for (const call of turn.calls) {
        const id = `toolu_${n}`;
        const source = assistant({ type: "tool_use", id, name: call.name, input: call.input }, "tool_use");
        add({
          type: "user",
          message: {
            role: "user",
            content: [{ type: "tool_result", tool_use_id: id, content: call.output, is_error: call.error === true }],
          },
          toolUseResult: call.result ?? (call.error ? `Error: ${call.output}` : call.output),
          sourceToolAssistantUUID: source,
        });
      }
  }
  rows.push({ type: "custom-title", customTitle: session.title, sessionId: session.id });
  return rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
}

/** Writes each session under `<dir>/projects`, aged by its `agoMs`. */
export function seedSessions(dir: string, sessions: Session[], where: { cwd: string; version: string; branch: string }): void {
  const project = path.join(dir, "projects", slug(where.cwd));
  fs.mkdirSync(project, { recursive: true });
  for (const s of sessions) {
    const file = path.join(project, `${s.id}.jsonl`);
    fs.writeFileSync(file, transcript(s, where));
    const at = new Date(Date.now() - (s.agoMs ?? 0));
    fs.utimesSync(file, at, at);
  }
}
