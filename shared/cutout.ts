const WHITE_MIN = 232
const CHROMA_MAX = 24

function isBackdrop(b: number, g: number, r: number, a: number): boolean {
  if (a < 20) return true
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return min >= WHITE_MIN && max - min <= CHROMA_MAX
}

export function cutWhiteEdges(bgra: Buffer, width: number, height: number): Buffer {
  if (width < 1 || height < 1 || bgra.length !== width * height * 4) {
    throw new Error('La imagen no se pudo leer.')
  }
  const out = Buffer.from(bgra)
  const seen = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let tail = 0

  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const index = y * width + x
    if (seen[index]) return
    const offset = index * 4
    if (!isBackdrop(out[offset], out[offset + 1], out[offset + 2], out[offset + 3])) return
    seen[index] = 1
    queue[tail] = index
    tail += 1
  }

  for (let x = 0; x < width; x += 1) {
    push(x, 0)
    if (height > 1) push(x, height - 1)
  }
  for (let y = 1; y < height - 1; y += 1) {
    push(0, y)
    if (width > 1) push(width - 1, y)
  }

  for (let head = 0; head < tail; head += 1) {
    const index = queue[head]
    const x = index % width
    const y = (index - x) / width
    const offset = index * 4
    out[offset] = 0
    out[offset + 1] = 0
    out[offset + 2] = 0
    out[offset + 3] = 0
    push(x - 1, y)
    push(x + 1, y)
    push(x, y - 1)
    push(x, y + 1)
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const offset = index * 4
      if (out[offset + 3] === 0) continue
      const neighbor =
        (x > 0 && seen[index - 1]) ||
        (x + 1 < width && seen[index + 1]) ||
        (y > 0 && seen[index - width]) ||
        (y + 1 < height && seen[index + width])
      if (!neighbor) continue
      const b = out[offset]
      const g = out[offset + 1]
      const r = out[offset + 2]
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      if (min < 200 || max - min > 30) continue
      const alpha = Math.round(255 * (1 - (min - 200) / (WHITE_MIN - 200)))
      out[offset + 3] = Math.max(0, Math.min(255, alpha))
      if (out[offset + 3] === 0) {
        out[offset] = 0
        out[offset + 1] = 0
        out[offset + 2] = 0
      }
    }
  }

  return out
}
