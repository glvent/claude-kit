// PNG headers and cell sizes for thumbnails. No `$` and no drawing here.

// The cells a thumbnail may take.
export type CellBox = { maxColumns: number; maxRows: number }

// Fits a w by h picture into a cell box. Terminal cells are about twice as tall
// as they are wide, so a row holds two columns' worth of pixels.
export function fitImage(w: number, h: number, box: CellBox): { columns: number; rows: number } {
  const aspect = h / w
  let columns = Math.max(1, Math.min(box.maxColumns, 255))
  let rows = Math.round((columns * aspect) / 2)
  if (rows > box.maxRows) {
    rows = box.maxRows
    columns = Math.round((rows * 2) / aspect)
  }
  return {
    columns: Math.max(1, Math.min(255, columns, box.maxColumns)),
    rows: Math.max(1, Math.min(255, rows)),
  }
}

// Width and height from a PNG's IHDR chunk (bytes 16..23).
export function pngSize(head: Uint8Array): { w: number; h: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47]
  if (head.length < 24 || sig.some((b, i) => head[i] !== b)) return null
  const dv = new DataView(head.buffer, head.byteOffset, head.byteLength)
  const w = dv.getUint32(16)
  const h = dv.getUint32(20)
  return w > 0 && h > 0 ? { w, h } : null
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// Decodes a short base64 string (padding-free prefix) into bytes.
export function decodeBase64(s: string): Uint8Array {
  const out: number[] = []
  let bits = 0
  let acc = 0
  for (const ch of s) {
    const v = B64.indexOf(ch)
    if (v < 0) break
    acc = (acc << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.push((acc >> bits) & 0xff)
    }
  }
  return new Uint8Array(out)
}
