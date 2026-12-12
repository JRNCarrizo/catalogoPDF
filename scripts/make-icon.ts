import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import pngToIco from 'png-to-ico'

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([name, data])) >>> 0)
  return Buffer.concat([length, name, data, crc])
}

function insideRoundRect(x: number, y: number, size: number, radius: number): boolean {
  if (x < 0 || y < 0 || x >= size || y >= size) return false
  const left = x < radius
  const right = x >= size - radius
  const top = y < radius
  const bottom = y >= size - radius
  if (!(left || right) || !(top || bottom)) return true
  const cx = left ? radius : size - radius - 1
  const cy = top ? radius : size - radius - 1
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2
}

function ellipse(u: number, v: number, cx: number, cy: number, rx: number, ry: number): boolean {
  return ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1
}

function colorAt(x: number, y: number, size: number): [number, number, number, number] {
  if (!insideRoundRect(x, y, size, size * 0.22)) return [0, 0, 0, 0]
  const u = x / size
  const v = y / size
  const body = ellipse(u, v, 0.5, 0.67, 0.2, 0.27)
  const neck = u >= 0.455 && u <= 0.545 && v >= 0.16 && v <= 0.46
  const lip = u >= 0.425 && u <= 0.575 && v >= 0.115 && v <= 0.185
  const foil = lip && v <= 0.15
  const band = body && v >= 0.5 && v <= 0.545
  const label = body && u >= 0.4 && u <= 0.6 && v >= 0.59 && v <= 0.78
  if (foil || band) return [196, 163, 90, 255]
  if (label) return [78, 28, 36, 255]
  if (neck || lip || body) return [244, 232, 214, 255]
  return [114, 47, 55, 255]
}

function draw(size: number): Buffer {
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let red = 0
      let green = 0
      let blue = 0
      let alpha = 0
      const samples = 2
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const color = colorAt(x + (sx + 0.5) / samples, y + (sy + 0.5) / samples, size)
          red += color[0]
          green += color[1]
          blue += color[2]
          alpha += color[3]
        }
      }
      const index = (y * size + x) * 4
      const count = samples * samples
      pixels[index] = Math.round(red / count)
      pixels[index + 1] = Math.round(green / count)
      pixels[index + 2] = Math.round(blue / count)
      pixels[index + 3] = Math.round(alpha / count)
    }
  }

  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

async function main() {
  const directory = path.join(process.cwd(), 'build')
  fs.mkdirSync(directory, { recursive: true })
  const sizes = [16, 32, 48, 256]
  const files = sizes.map((size) => {
    const file = path.join(directory, `icon-${size}.png`)
    fs.writeFileSync(file, draw(size))
    return file
  })
  fs.copyFileSync(files[3], path.join(directory, 'icon.png'))
  const converter = (typeof pngToIco === 'function' ? pngToIco : pngToIco.default) as (
    inputs: string[]
  ) => Promise<Buffer>
  const ico = await converter(files)
  fs.writeFileSync(path.join(directory, 'icon.ico'), ico)
  console.log('Icono listo en build/icon.ico')
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
