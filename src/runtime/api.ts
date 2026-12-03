// What the bundle sees of the runtime. The runtime itself is plain JavaScript
// (runtime.js), since it is injected into the binary as text.

export type SlotKind = "fill" | "props" | "value" | "gate";

export type RuntimeApi = {
  abi: number;
  /** Slot names the binary carries. */
  slots: readonly string[];
  /** Host binding names the binary exposes on `globalThis.__claudeSkinHost`. */
  host: readonly string[];
  /** Appends a line to `runtime.log`. */
  log(message: string): void;
  /**
   * Registers what fills one slot. `fill` takes a component, which gets the
   * slot's props plus `stock`, a function returning the original element.
   * The other kinds take a pure `(stock, ctx) => value`. When anything a
   * feature registered throws, the whole feature is off until restart.
   */
  add(feature: string, kind: SlotKind, name: string, fn: unknown): void;
};

/** `bundle.cjs`'s exports. */
export type Bundle = {
  abi: number;
  register(api: RuntimeApi): void;
};
