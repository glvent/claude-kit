// Image headers and cell sizes for thumbnails. No `$` and no drawing here.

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

export type ImageFormat = 'png' | 'jpeg' | 'gif' | 'webp'

// The bytes read from a file's start to find its size: a JPEG's frame header
// can sit behind large metadata blocks.
export const HEAD_BYTES = 65536

// Format, width and height from the start of a PNG, JPEG, GIF or WebP file.
export function imageSize(head: Uint8Array): { w: number; h: number; format: ImageFormat } | null {
  const dv = new DataView(head.buffer, head.byteOffset, head.byteLength)
  const sized = (format: ImageFormat, w: number, h: number) => (w > 0 && h > 0 ? { w, h, format } : null)
  const png = pngSize(head)
  if (png) return { ...png, format: 'png' }
  // GIF: "GIF8", then little-endian width and height at 6 and 8.
  if (head.length >= 10 && head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38) {
    return sized('gif', dv.getUint16(6, true), dv.getUint16(8, true))
  }
  // WebP: "RIFF" .... "WEBP", then a VP8, VP8L or VP8X chunk.
  if (head.length >= 30 && ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') {
    const chunk = ascii(head, 12, 4)
    if (chunk === 'VP8X') return sized('webp', 1 + u24(head, 24), 1 + u24(head, 27))
    if (chunk === 'VP8L') {
      const bits = dv.getUint32(21, true)
      return sized('webp', 1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff))
    }
    if (chunk === 'VP8 ') return sized('webp', dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff)
    return null
  }
  // JPEG: walk the segments to the first start-of-frame marker.
  if (head.length >= 4 && head[0] === 0xff && head[1] === 0xd8) {
    let at = 2
    while (at + 9 <= head.length) {
      if (head[at] !== 0xff) return null
      const marker = head[at + 1]!
      if (marker === 0xff) {
        at++
        continue
      }
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isFrame) return sized('jpeg', dv.getUint16(at + 7), dv.getUint16(at + 5))
      at += 2 + dv.getUint16(at + 2)
    }
  }
  return null
}

// A little-endian 24-bit number.
const u24 = (bytes: Uint8Array, at: number) => bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16)

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length))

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
