import type { Paths } from "../paths.ts";
import { builtFingerprint, bundleFingerprint } from "./build.ts";
import { matchesStamp, patchFingerprint, readState } from "../install/state.ts";

/** Runs on every /reload, so the up-to-date path imports nothing heavy. */
export async function up(paths: Paths, opts: { log: (line: string) => void }): Promise<number> {
  const { log } = opts;
  const state = readState(paths);
  if (state.held) {
    log("claude-skin: held by `claude-skin restore`; run `claude-skin apply` to patch again");
    return 0;
  }
  // A failed build must not stop the apply check; it only makes `up` fail at the end.
  let buildFailed = false;
  if (builtFingerprint(paths) !== bundleFingerprint(paths)) {
    const { build } = await import("./build.ts");
    buildFailed = (await build(paths, { log })) !== 0;
  }
  if (
    state.binary === paths.binary &&
    state.patchFingerprint === patchFingerprint(paths) &&
    (await matchesStamp(paths.binary, state.installed, { quick: true }))
  )
    return buildFailed ? 1 : 0;
  log("\x1b[2mRe-applying claude-skin patches (about 20s)...\x1b[0m");
  const { apply } = await import("./apply.ts");
  const code = await apply(paths, { strict: false, out: null, log });
  return code === 0 && buildFailed ? 1 : code;
}
