// The screens `tweakcc skin screens` keeps a reference of. Every word in them
// is made up: the references are committed.
import type { Session } from "./session.ts";
import type { Click } from "./snap.ts";

export type Scene = {
  name: string;
  /** What the contact sheet says above it. */
  title: string;
  /** The session to open, by id. Without one, Claude Code starts a new chat. */
  resume?: string;
  /** Sent once the screen has settled, one at a time. */
  keys?: (string | Click)[];
  /** The title sweeps for as long as the scene is open. */
  sweeps?: true;
  /** Text that shows the scene is drawn. */
  until: string;
};

const hour = 3600_000;
const id = (n: number): string => `0000000${n}-0000-4000-8000-000000000000`;

const REPLY = `The retry now backs off, so a **busy server** gets time to recover (it used to be hit at once).

## What changed

- \`fetchPage()\` waits twice as long after each failure
- *Timeouts* count as failures too
1. Run \`npm test -- --grep retry\`
2. Check \`src/net/retry.ts\`

> Three attempts is still the limit.

\`\`\`ts
// Waits 200, 400, then 800 ms.
export async function retry<T>(run: () => Promise<T>, limit = 3): Promise<T> {
  for (let i = 0; i < limit; i++) {
    try { return await run(); } catch (error) { await sleep(200 * 2 ** i); }
  }
  throw new Error("gave up");
}
\`\`\`

The accent is \`#3b82f6\`.`;

const bash = (command: string, description: string, stdout: string) => ({
  name: "Bash",
  input: { command, description },
  output: stdout,
  result: { stdout, stderr: "", interrupted: false, isImage: false, noOutputExpected: false },
});

export const sessions: Session[] = [
  {
    id: id(1),
    title: "Back off retries",
    agoMs: 2.5 * hour,
    turns: [{ prompt: "make the retry in @src/net/retry.ts back off" }, { reply: REPLY }, { took: 42_000 }],
  },
  {
    id: id(2),
    title: "Fix the login test",
    agoMs: 26 * hour,
    turns: [
      { prompt: "fix the failing login test" },
      {
        calls: [
          bash("npm test -- login", "Run the login tests", "1 passed"),
          {
            name: "Read",
            input: { file_path: "/demo/src/login.ts" },
            output: "1\texport const limit = 3;",
            result: {
              type: "text",
              file: { filePath: "/demo/src/login.ts", content: "export const limit = 3;", numLines: 1, startLine: 1, totalLines: 1 },
            },
          },
          { name: "Bash", input: { command: "npm run lint", description: "Lint the project" }, output: "Exit code 1\n1 problem", error: true },
          {
            name: "Edit",
            input: { file_path: "/demo/src/login.ts", old_string: "limit = 3", new_string: "limit = 5", replace_all: false },
            output: "The file /demo/src/login.ts has been updated.",
            result: {
              filePath: "/demo/src/login.ts",
              oldString: "limit = 3",
              newString: "limit = 5",
              originalFile: "export const limit = 3;\n",
              structuredPatch: [
                { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ["-export const limit = 3;", "+export const limit = 5;"] },
              ],
              userModified: false,
              replaceAll: false,
            },
          },
        ],
      },
      { reply: "The login test passes. One lint problem is left." },
      { took: 95_000 },
    ],
  },
  { id: id(3), title: "Plan the settings page", agoMs: 75 * hour, turns: [{ prompt: "plan the settings page" }, { reply: "Here is a plan." }] },
];

export const scenes: Scene[] = [
  { name: "empty", title: "New chat", until: "demo ›" },
  { name: "draft", title: "Draft prompt", until: "demo ›", keys: ["/review @src/login.ts see https://example.com/spec"] },
  { name: "menu", title: "Command menu", until: "demo ›", keys: ["/re"] },
  { name: "reply", title: "Reply", until: "3b82f6", resume: id(1) },
  { name: "tools", title: "Tool calls", until: "lint problem is left", resume: id(2) },
  { name: "tools-open", title: "Tool calls, unfolded", until: "lint problem is left", resume: id(2), keys: [{ click: "1 failed" }] },
  { name: "sessions", title: "Resume picker", until: "demo ›", keys: ["/resume", "\r"], sweeps: true },
];
