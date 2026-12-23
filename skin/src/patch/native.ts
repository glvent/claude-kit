// The fork exports a stable reader for the slot fixture generator.
import path from "node:path";
import { pathToFileURL } from "node:url";

export type NativeModule = { name: string; contents: Buffer; encoding: number; loader: number };
export type Native = {
  extractNativeInstallationModules(binary: string): Promise<{ modules: NativeModule[] } | null>;
};

export async function loadNative(tweakccDist: string): Promise<Native> {
  return import(pathToFileURL(path.join(tweakccDist, "lib/index.mjs")).href);
}

export function decode(m: NativeModule): string {
  return m.encoding === 2
    ? m.contents.toString("utf16le")
    : m.encoding === 1
      ? m.contents.toString("latin1")
      : m.contents.toString("utf8");
}
