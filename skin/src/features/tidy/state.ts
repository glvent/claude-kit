// Fold state for the tidy features: plain module stores that components read
// through useSyncExternalStore. State lives for the process, so folds reset on
// restart.
import { useSyncExternalStore } from "react";

/** One value per key, such as whether the run with this request id is open. */
export type Family<T> = {
  get(key: string): T;
  set(key: string, next: (value: T) => T): void;
  /** The value for `key`; the component redraws when it changes. */
  use(key: string): T;
  /** Drops every key, back to the initial value. */
  reset(): void;
};

export function family<T>(initial: T): Family<T> {
  const values = new Map<string, T>();
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const get = (key: string): T => (values.has(key) ? (values.get(key) as T) : initial);
  return {
    get,
    set(key, next) {
      const value = next(get(key));
      if (Object.is(value, get(key))) return;
      values.set(key, value);
      for (const l of [...listeners]) l();
    },
    use: (key) => useSyncExternalStore(subscribe, () => get(key)),
    reset() {
      values.clear();
      for (const l of [...listeners]) l();
    },
  };
}

/** A single value: a family with one key. */
export type Cell<T> = { get(): T; set(next: (value: T) => T): void; use(): T; reset(): void };

export function cell<T>(initial: T): Cell<T> {
  const f = family(initial);
  return { get: () => f.get(""), set: (next) => f.set("", next), use: () => f.use(""), reset: f.reset };
}
