// tweakcc's module extract and repack for the native binary. It lives in
// tweakcc's dist dir under a hashed file name, so it is found by pattern.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export type NativeModule = { name: string; contents: Buffer; encoding: number; loader: number };
export type Native = {
  extractNativeInstallationModules(binary: string): { modules: NativeModule[] } | null;
  repackNativeInstallationModuleGraph(source: string, changed: Map<string, Buffer>, out: string): void;
};

export async function loadNative(tweakccDist: string): Promise<Native> {
  const dist = fs.realpathSync(tweakccDist);
  const file = fs.readdirSync(dist).find((f) => /^nativeInstallation-.*\.mjs$/.test(f));
  if (!file) throw new Error(`no nativeInstallation-*.mjs in ${dist}`);
  return (await import(pathToFileURL(path.join(dist, file)).href)) as Native;
}

export function decode(m: NativeModule): string {
  return m.encoding === 2
    ? m.contents.toString("utf16le")
    : m.encoding === 1
      ? m.contents.toString("latin1")
      : m.contents.toString("utf8");
}
