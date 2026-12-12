import { app, nativeImage, type NativeImage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { cutWhiteEdges } from '@shared/cutout'

const PNG_SIGNATURE = '89504e470d0a1a0a'

export function photosDir(): string {
  return path.join(app.getPath('userData'), 'photos')
}

export function photoFile(imageFile: string): string | null {
  const filename = path.basename(imageFile)
  if (!/^[a-zA-Z0-9-]{8,80}\.png$/.test(filename)) return null
  return path.join(photosDir(), filename)
}

export function removePhoto(imageFile: string) {
  const file = photoFile(imageFile)
  if (file && fs.existsSync(file)) fs.rmSync(file)
}

function pixelsOf(image: NativeImage): { bitmap: Buffer; width: number; height: number } {
  const bitmap = Buffer.from(image.toBitmap())
  const dip = image.getSize()
  const scale = image.getScaleFactors()[0] ?? 1
  const scaled = { width: Math.round(dip.width * scale), height: Math.round(dip.height * scale) }
  if (bitmap.length === scaled.width * scaled.height * 4) return { bitmap, ...scaled }
  if (bitmap.length === dip.width * dip.height * 4) return { bitmap, width: dip.width, height: dip.height }
  throw new Error('No se pudo leer la imagen. Usá un PNG o un JPG.')
}

export function pngWithoutWhiteBackdrop(sourcePath: string): Buffer {
  let image = nativeImage.createFromPath(sourcePath)
  if (image.isEmpty()) throw new Error('No se pudo leer la imagen. Usá un PNG o un JPG.')
  const size = image.getSize()
  const longest = Math.max(size.width, size.height)
  if (longest > 900) {
    const scale = 900 / longest
    image = image.resize({
      width: Math.max(1, Math.round(size.width * scale)),
      height: Math.max(1, Math.round(size.height * scale)),
      quality: 'best'
    })
  }
  const { bitmap, width, height } = pixelsOf(image)
  const cut = cutWhiteEdges(bitmap, width, height)
  const png = nativeImage.createFromBitmap(cut, { width, height, scaleFactor: 1 }).toPNG()
  if (png.length < 8) throw new Error('No se pudo preparar la imagen.')
  return png
}

export function pngFromBase64(base64: string): Buffer {
  const cleaned = base64.replace(/^data:image\/png;base64,/, '').trim()
  const bytes = Buffer.from(cleaned, 'base64')
  if (bytes.length < 8 || bytes.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) {
    throw new Error('La foto no quedó en un formato válido.')
  }
  if (bytes.length > 8 * 1024 * 1024) throw new Error('La foto quedó demasiado pesada.')
  return bytes
}
