import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { emptyJavaScriptGraph } from './aot';
import { extractVersion } from './installationDetection';

function graph() {
  const footer = 2 * 52;
  const tail = Buffer.alloc(footer + 64);
  tail.writeBigUInt64LE(BigInt(footer), footer);
  tail.writeUInt32LE(footer, footer + 12);
  tail.writeUInt32LE(1 << 14, footer + 28);
  tail[49] = 1;
  tail[52 + 49] = 5;
  tail.writeUInt32LE(50, 52 + 12);
  tail.write('\n---- Bun! ----\n', footer + 32);
  return tail;
}

describe('compiled Claude Code', () => {
  it('stops before a versioned AOT path can be treated as a new native backup', async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'tweakcc-aot-'));
    try {
      const file = path.join(folder, '2.1.357');
      await writeFile(file, graph());
      await expect(extractVersion(file, 'native-binary')).rejects.toThrow(
        'skin run'
      );
      await writeFile(file, 'old fixture');
      expect(await extractVersion(file, 'native-binary')).toBe('2.1.357');
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it('recognizes empty JS entries even with assets and a trailing signature', () => {
    expect(emptyJavaScriptGraph(graph())).toBe(true);
  });

  it('does not mistake source-bearing, malformed or unrelated data for AOT', () => {
    const source = graph();
    source[12] = 1;
    const assetEntry = graph();
    assetEntry[104 + 16] = 1;
    const outOfBounds = graph();
    outOfBounds[104 + 8] = 64;
    const noFlag = graph();
    noFlag[104 + 29] = 0;
    for (const data of [
      source,
      assetEntry,
      outOfBounds,
      noFlag,
      graph().subarray(1),
      Buffer.from('BUNAOT01'),
    ])
      expect(emptyJavaScriptGraph(data)).toBe(false);
  });
});
