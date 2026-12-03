// Shared contract between the patch engine, the install steps and the CLI.

/** What a patch may ask of the engine. */
export type PatchContext = {
  /**
   * The local names under which `src` imports the helpers whose definition
   * (in the chunk that exports them) passes `test`. See patch/imports.ts.
   */
  imported: (src: string, test: (text: string, name: string) => boolean) => string[];
};

/**
 * One rewrite over one module source.
 * - `null`: the anchor is not in this module.
 * - the same string: the module already carries this patch.
 * - a new string: the patched source.
 * - throws: a primary anchor matched but a later one did not.
 */
export type Patch = (src: string, ctx: PatchContext) => string | null;

/** Patches that must land together. `patches` and `requires` hold names. */
export type Feature = {
  name: string;
  patches: string[];
  /** Features this one builds on. It is skipped when any of them is skipped. */
  requires?: string[];
  /** Runs only when the named feature is skipped: the old way to draw what that one draws. */
  unless?: string;
  /** Each patch must change exactly one module, as a host binding has one defining chunk. */
  unique?: boolean;
  /** Slot names its patches add to the binary. */
  slots?: string[];
  /** Host binding names its patches expose on `globalThis.__claudeSkinHost`. */
  host?: string[];
};

/** Every JavaScript module of a binary, decoded, in graph order. */
export type ModuleSet = {
  names: string[];
  sources: string[];
};

export type WorkerInput = {
  names: string[];
  sources: string[];
  /** Indices into `sources` that this worker patches. */
  mine: number[];
  /** File URLs of modules that each export `patches: Patch[]`. They run in this order. */
  patchModules: string[];
  /** By patch index: false skips the patch. */
  enabled: boolean[];
};

/** What one patch did across the modules of one worker, or of all workers once merged. */
export type PatchOutcome = {
  /** It returned non-null for at least one module. */
  found: boolean;
  /** It returned a module's source unchanged at least once: that module already carried it. */
  already: boolean;
  /** The first error it threw, as text. */
  error?: string;
  /** Module indices whose source it changed. */
  touched: number[];
};

export type WorkerOutput = {
  /** `[module index, new source]` for every module this worker changed. */
  changed: [number, string][];
  /** By patch index. */
  outcomes: PatchOutcome[];
};

export type FeatureResult = {
  name: string;
  status: "applied" | "skipped";
  /** Why it was skipped, in one line. */
  reason?: string;
  patches: string[];
};

export type RewriteResult = {
  /** Module name to new source, for every changed module. */
  changed: Map<string, string>;
  features: FeatureResult[];
  /** Names of patches that found a module already carrying them: the input was not pristine. */
  contaminated: string[];
  /** Rewrite passes run. More than one means a feature was dropped and the rest re-applied. */
  passes: number;
};

/**
 * Runs once per pass over the rewritten modules, before the syntax gate, with
 * the features that applied. Returns the modules to repack.
 */
export type Finish = (changed: Map<string, string>, applied: Feature[]) => Map<string, string>;

/** Returns module name to the first syntax error, for each module that fails to parse. */
export type SyntaxGate = (modules: Map<string, string>) => Promise<Map<string, string>>;

export type FileStamp = {
  sha256: string;
  size: number;
  mtimeMs: number;
};

/** `~/.tweakcc/claude-skin/state.json`. */
export type State = {
  version: 1;
  /** The install path this state describes. */
  binary: string | null;
  /** The installed binary as claude-skin last wrote it. A different file there is fresh from tweakcc. */
  installed: FileStamp | null;
  /** `base.bin`: the tweakcc-only binary every apply starts from. */
  base: FileStamp | null;
  /** Fingerprint of the patch sources at the last apply. */
  patchFingerprint: string | null;
  /** Set by `restore`, cleared by `apply`: `up` leaves the binary alone while it is set. */
  held: boolean;
};

export type Report = {
  at: string;
  command: "apply" | "check" | "restore";
  binary: string;
  /** The file the modules were read from. */
  base: string;
  adoptedBase: boolean;
  strict: boolean;
  /** `--out` path, or null for an install. */
  out: string | null;
  /** The install path was replaced. */
  installed: boolean;
  changedModules: string[];
  features: FeatureResult[];
  passes: number;
  /** Legacy patch files that differ between the repo and `~/.tweakcc/custom-patches`. */
  warnings: string[];
  durationMs: number;
  /** Set when the run failed as a whole. */
  error?: string;
};
