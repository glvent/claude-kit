import { open } from 'node:fs/promises';

const trailer = Buffer.from('\n---- Bun! ----\n');
const recordSize = 52;

// The AOT Mach-O payload spans three segments. Read the actual Bun offsets
// at its end, before the signature. A magic string alone also occurs in Bun's
// own code and is not evidence that the application shipped without source.
export function emptyJavaScriptGraph(tail: Buffer): boolean {
  const end = tail.lastIndexOf(trailer) - 32;
  if (end < 0 || !(tail.readUInt32LE(end + 28) & (1 << 14))) return false;
  const size = Number(tail.readBigUInt64LE(end));
  const start = end - size + tail.readUInt32LE(end + 8);
  const length = tail.readUInt32LE(end + 12);
  const entry = tail.readUInt32LE(end + 16);
  if (
    !Number.isSafeInteger(size) ||
    start < 0 ||
    start + length > end ||
    length % recordSize ||
    entry >= length / recordSize
  )
    return false;
  for (let i = 0; i < length / recordSize; i++) {
    const offset = start + i * recordSize;
    const js = tail[offset + 49] === 1;
    if (i === entry && !js) return false;
    if (js && tail.readUInt32LE(offset + 12) !== 0) return false;
  }
  return true;
}

export async function isAotBuild(file: string): Promise<boolean> {
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    const tail = Buffer.alloc(Math.min(size, 4 << 20));
    const { bytesRead } = await handle.read(
      tail,
      0,
      tail.length,
      size - tail.length
    );
    return emptyJavaScriptGraph(tail.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}
