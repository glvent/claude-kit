// Keep the host bridge small. Node loads the skin from the checkout so its
// workers, TSX sources and file-relative paths survive a normal tsdown build.
import { CONFIG_DIR, NATIVE_BINARY_BACKUP_FILE } from './config';

export interface SkinSession {
  rewrite(sources: Map<string, string>): Promise<string>;
  install(repack: (output: string) => Promise<void>): Promise<void>;
  fingerprint: string;
  close(error?: unknown): void;
}

interface SkinModule {
  main(args: string[]): Promise<number>;
  begin(
    binary: string,
    base: string,
    version: string,
    dir: string
  ): SkinSession;
}

const load = async (): Promise<SkinModule> => {
  const entry = new URL('../skin/src/integrate.ts', import.meta.url);
  return import(entry.href);
};

export async function runSkin(args: string[]) {
  process.env.TWEAKCC_CONFIG_DIR = CONFIG_DIR;
  process.exitCode = await (await load()).main(args);
}

export async function beginSkin(binary: string, version: string) {
  return (await load()).begin(
    binary,
    NATIVE_BINARY_BACKUP_FILE,
    version,
    CONFIG_DIR
  );
}
