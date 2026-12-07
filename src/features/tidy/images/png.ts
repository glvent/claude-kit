// PNG headers and cell sizes for thumbnails. No `$` and no drawing here.

// The cells a thumbnail may take. `cellAspect` is a cell's height over its
// width; terminals report it, and 2 is the usual shape.
export type CellBox = { maxColumns: number; maxRows: number; cellAspect?: number }

// Fits a w by h picture into a cell box. The terminal draws the picture inside
// its cells keeping its shape, so a box of the wrong shape leaves a blank strip
// inside the border. Whole cells rarely match the shape exactly: of the sizes
// within a fifth of the largest, the first (largest) whose strip is under a
// quarter cell wins, else the one with the thinnest strip.
export function fitImage(w: number, h: number, box: CellBox): { columns: number; rows: number } {
  const ratio = h / w / (box.cellAspect && box.cellAspect > 0 ? box.cellAspect : 2)
  const maxColumns = Math.max(1, Math.min(box.maxColumns, 255))
  const maxRows = Math.max(1, Math.min(box.maxRows, 255))
  const largest = Math.min(maxColumns, maxRows / ratio)
  // The strip, in column widths, left by a box of c columns and r rows.
  const strip = (c: number, r: number) => {
    const tall = c * ratio
    return r >= tall ? (r - tall) / ratio : c - r / ratio
  }
  const fits: { columns: number; rows: number; strip: number }[] = []
  for (let c = maxColumns; c >= 1 && (c >= largest * 0.8 || fits.length === 0); c--) {
    const r = Math.max(1, Math.min(maxRows, Math.round(c * ratio)))
    fits.push({ columns: c, rows: r, strip: strip(c, r) })
  }
  const best = fits.find((f) => f.strip < 0.25) ?? fits.reduce((a, b) => (b.strip < a.strip ? b : a))
  return { columns: best.columns, rows: best.rows }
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
