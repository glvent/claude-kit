import { describe, expect, it, vi } from "vitest";
import { run, type Commands, type Env } from "./cli.ts";
import type { Paths } from "./paths.ts";

function setup() {
  const out: string[] = [];
  const err: string[] = [];
  const paths = { binary: "/x/claude" } as Paths;
  const commands = {
    launch: vi.fn(async () => 0),
    apply: vi.fn(async () => 0),
    build: vi.fn(async () => 0),
    up: vi.fn(async () => 0),
    check: vi.fn(async () => 0),
    restore: vi.fn(async () => 0),
    snap: vi.fn(async () => 0),
    doctor: vi.fn(async () => 0),
    scaffold: vi.fn(async () => 0),
    preview: vi.fn(async () => 0),
    find: vi.fn(async () => 0),
    sync: vi.fn(async () => 0),
  };
  const env: Env = {
    paths: () => paths,
    commands: commands as unknown as Commands,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
  };
  return { out, err, commands, env, paths };
}

describe("cli", () => {
  it("prints usage and returns 0 for no command and for help flags", async () => {
    for (const argv of [[], ["--help"], ["-h"], ["apply", "--help"], ["build", "-h"]]) {
      const t = setup();
      expect(await run(argv, t.env)).toBe(0);
      expect(t.out.join("\n")).toContain("usage: tweakcc skin");
      expect(t.commands.apply).not.toHaveBeenCalled();
    }
  });

  it("returns 2 with usage on stderr for an unknown command or flag", async () => {
    for (const argv of [["frob"], ["apply", "--nope"], ["up", "extra"], ["build", "--fast"], ["check", "--binary"]]) {
      const t = setup();
      expect(await run(argv, t.env)).toBe(2);
      expect(t.err.join("\n")).toContain("usage: tweakcc skin");
    }
  });

  it("runs doctor, and refuses its flags", async () => {
    const t = setup();
    expect(await run(["doctor"], t.env)).toBe(0);
    expect(t.commands.doctor).toHaveBeenCalledWith(t.paths, { log: t.env.out });
    expect(await run(["doctor", "--x"], setup().env)).toBe(2);
  });

  it("passes find its texts, chunk and size", async () => {
    const t = setup();
    expect(await run(["find", "one", "function a(", "--in", "bd03", "--chars", "900"], t.env)).toBe(0);
    expect(t.commands.find).toHaveBeenCalledWith(t.paths, { texts: ["one", "function a("], in: "bd03", chars: 900 }, t.env.out);
    expect(await run(["find"], setup().env)).toBe(2);
  });

  it("passes new its kind, name and anchor", async () => {
    const t = setup();
    await run(["new", "slot", "promptRow", "--anchor", "a(b)"], t.env);
    expect(t.commands.scaffold).toHaveBeenCalledWith(t.paths, { kind: "slot", name: "promptRow", anchor: "a(b)", log: t.env.out });
    const u = setup();
    await run(["new", "feature", "promptRow"], u.env);
    expect(u.commands.scaffold).toHaveBeenCalledWith(u.paths, { kind: "feature", name: "promptRow", anchor: null, log: u.env.out });
    for (const argv of [["new"], ["new", "thing", "x"], ["new", "feature"], ["new", "slot", "x"], ["new", "feature", "x", "--anchor", "y"]]) {
      const v = setup();
      expect(await run(argv, v.env)).toBe(2);
      expect(v.commands.scaffold).not.toHaveBeenCalled();
    }
  });

  it("passes preview its component and flags", async () => {
    const t = setup();
    await run(["preview", "Header", "--cols", "80", "--props", "{}"], t.env);
    expect(t.commands.preview).toHaveBeenCalledWith(t.paths, { name: "Header", props: "{}", cols: 80, rows: undefined, wait: undefined }, t.env.out);
    expect(await run(["preview"], setup().env)).toBe(2);
  });

  it("forwards Claude options and keeps the separator for the launcher", async () => {
    const t = setup();
    const args = ["--binary", "/a path/claude", "--", "--resume", "chat"];
    expect(await run(["run", ...args], t.env)).toBe(0);
    expect(t.commands.launch).toHaveBeenCalledWith(t.paths, args, t.env.err);
    expect(await run(["run", "--binary"], t.env)).toBe(2);
  });

  it("passes apply flags through", async () => {
    const t = setup();
    await run(["apply", "--strict", "--out", "/tmp/o"], t.env);
    expect(t.commands.apply).toHaveBeenCalledWith(t.paths, { strict: true, out: "/tmp/o", log: t.env.out });
    const u = setup();
    await run(["apply"], u.env);
    expect(u.commands.apply).toHaveBeenCalledWith(u.paths, { strict: false, out: null, log: u.env.out });
  });

  it("passes check, up and restore flags through", async () => {
    const t = setup();
    await run(["check", "--binary", "/b"], t.env);
    expect(t.commands.check).toHaveBeenCalledWith(t.paths, { binary: "/b", log: t.env.out });
    await run(["build"], t.env);
    expect(t.commands.build).toHaveBeenCalledWith(t.paths, { log: t.env.out });
    await run(["up"], t.env);
    expect(t.commands.up).toHaveBeenCalledWith(t.paths, { log: t.env.out });
    await run(["restore"], t.env);
    expect(t.commands.restore).toHaveBeenCalledWith(t.paths, { log: t.env.out });
  });

  it("passes sync flags through", async () => {
    const t = setup();
    await run(["sync", "--dry-run"], t.env);
    expect(t.commands.sync).toHaveBeenCalledWith(t.paths, { dryRun: true, log: t.env.out });
    await run(["sync"], t.env);
    expect(t.commands.sync).toHaveBeenLastCalledWith(t.paths, { dryRun: false, log: t.env.out });
    expect(await run(["sync", "--nope"], t.env)).toBe(2);
  });

  it("returns the command's exit code", async () => {
    const t = setup();
    t.commands.up.mockResolvedValueOnce(1);
    expect(await run(["up"], t.env)).toBe(1);
  });

  it("parses snap flags, with --keys repeatable", async () => {
    const t = setup();
    await run(
      ["snap", "--cols", "100", "--rows", "30", "--keys", "a\\r", "--keys", "b", "--until", "ready", "--wait", "5000",
        "--settle", "200", "--settings", '{"a":1}', "--seed", "/s", "--cwd", "/c", "--keep", "--json", "--out", "/f", "--binary", "/b"],
      t.env,
    );
    expect(t.commands.snap).toHaveBeenCalledWith(
      t.paths,
      {
        binary: "/b", cols: 100, rows: 30, keys: ["a\\r", "b"], until: "ready", wait: 5000, settle: 200,
        settings: '{"a":1}', seed: "/s", cwd: "/c", keep: true, json: true, out: "/f",
      },
      t.env.out,
    );
  });

  it("rejects a non-numeric size", async () => {
    const t = setup();
    expect(await run(["snap", "--cols", "wide"], t.env)).toBe(2);
    expect(t.commands.snap).not.toHaveBeenCalled();
  });
});
