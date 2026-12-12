import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_PDF_OPTIONS, DEFAULT_SETTINGS } from '../shared/types'
import type { Product } from '../shared/types'
import { cutWhiteEdges } from '../shared/cutout'
import { formatMoney, isNewerVersion, parseManifest, parseMoney, parseUpdateFeed, selectProducts } from '../shared/format'
import { renderCatalog } from '../src/main/pdf'
import { openStore } from '../src/main/store'

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message)
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vinoteca-'))
const store = openStore(path.join(temp, 'vinoteca.json'))
const first = store.load()
assert(first.products.length === 4, 'el stock inicial tiene que traer 4 ejemplos')
assert(first.products.some((product) => product.name === 'Malbec Reserva'), 'falta el Malbec de ejemplo')

const saved = store.saveProduct({
  name: 'Torrontés de la Peña',
  winery: 'Viña Peña',
  varietal: 'Torrontés',
  type: 'blanco',
  vintage: '2024',
  volumeMl: 750,
  price: 6500.5,
  stock: 3,
  description: 'Flores, cáscara de naranja y un final fresco.',
  published: true
})
assert(saved.sample === false, 'un vino nuevo no es un ejemplo')
assert(store.load().products.length === 5, 'guardar tiene que sumar un vino')

let failed = false
try {
  store.saveProduct({ ...saved, name: '   ', stock: 1, price: 1, volumeMl: 750, published: true, description: '', winery: '', varietal: '', type: 'tinto', vintage: '' })
  failed = true
} catch {
  failed = false
}
assert(!failed, 'un vino sin nombre no se puede guardar')

const cleared = store.clearSamples()
assert(cleared === 4, 'borrar ejemplos tiene que sacar los 4 de muestra')
assert(store.load().products.length === 1, 'el vino propio tiene que quedar')

assert(parseMoney('8.500') === 8500, '8.500 tiene que leerse como ocho mil quinientos')
assert(parseMoney('8500,50') === 8500.5, 'la coma decimal no se leyó bien')
assert(parseMoney('8.5') === 8.5, '8.5 tiene que quedar como decimal')
assert(formatMoney(8500, 'ARS').includes('8.500') || formatMoney(8500, 'ARS').includes('8500'), 'el precio no se formatea')

assert(isNewerVersion('1.0.1', '1.0.0'), '1.0.1 es más nueva que 1.0.0')
assert(!isNewerVersion('1.0.0', '1.0.0'), 'la misma versión no es una actualización')
assert(!isNewerVersion('1.0.0', '1.2.0'), 'una versión vieja no tiene que ofrecerse')

const manifest = parseManifest({
  version: '1.2.0',
  url: 'https://ejemplo.com/Vinoteca-Setup-1.2.0.exe',
  notes: 'Mejoras'
})
assert(manifest.version === '1.2.0', 'el manifiesto no guardó la versión')
let rejected = false
try {
  parseManifest({ version: '1.2.0', url: 'https://ejemplo.com/pagina', notes: '' })
} catch {
  rejected = true
}
assert(rejected, 'un enlace que no es .exe tiene que rechazarse')

const release = parseUpdateFeed({
  tag_name: 'v1.0.2',
  body: 'Precios nuevos',
  assets: [
    {
      name: 'notas.txt',
      browser_download_url: 'https://github.com/JRNCarrizo/catalogoPDF/releases/download/v1.0.2/notas.txt'
    },
    {
      name: 'Vinoteca-Setup-1.0.2.exe',
      browser_download_url:
        'https://github.com/JRNCarrizo/catalogoPDF/releases/download/v1.0.2/Vinoteca-Setup-1.0.2.exe'
    }
  ]
})
assert(release.version === '1.0.2', 'el release de GitHub no guardó la versión')
assert(release.url.endsWith('Vinoteca-Setup-1.0.2.exe'), 'el release tiene que elegir el .exe')
assert(release.notes === 'Precios nuevos', 'el release no guardó las notas')

const width = 8
const height = 8
const pixels = Buffer.alloc(width * height * 4)
for (let index = 0; index < width * height; index += 1) {
  pixels[index * 4] = 250
  pixels[index * 4 + 1] = 250
  pixels[index * 4 + 2] = 250
  pixels[index * 4 + 3] = 255
}
for (let y = 2; y <= 5; y += 1) {
  for (let x = 2; x <= 5; x += 1) {
    const offset = (y * width + x) * 4
    const edge = x === 2 || x === 5 || y === 2 || y === 5
    pixels[offset] = edge ? 20 : 255
    pixels[offset + 1] = edge ? 20 : 255
    pixels[offset + 2] = edge ? 90 : 255
    pixels[offset + 3] = 255
  }
}
const cut = cutWhiteEdges(pixels, width, height)
assert(cut[3] === 0, 'el blanco del borde tiene que desaparecer')
assert(cut[((3 * width + 3) * 4) + 3] === 255, 'el blanco encerrado por la etiqueta tiene que quedar')
assert(cut[((2 * width + 2) * 4) + 2] === 90, 'el color de la botella tiene que quedar')

const listed = selectProducts(store.load().products, { ...DEFAULT_PDF_OPTIONS, onlyInStock: true })
assert(listed.length === 1, 'el filtro del catálogo dejó afuera el vino con stock')

async function main() {
  const baseProduct = store.load().products[0]
  const many: Product[] = Array.from({ length: 40 }, (_, index) => ({
    ...baseProduct,
    id: `vino-${index}`,
    name: index % 2 === 0 ? `Malbec ${index}` : `Chardonnay ${index}`,
    type: index % 2 === 0 ? 'tinto' : 'blanco',
    description: 'Notas de ciruela, vainilla y un final largo para probar el salto de página.',
    stock: 2
  }))

  const settings = { ...DEFAULT_SETTINGS, businessName: 'Viña de Ana', city: 'Mendoza', phone: '261 000 0000' }
  const pdf = await renderCatalog({
    products: [{ ...baseProduct, winery: 'Viña Peña', description: 'Añada con ñandú y flores.' }, ...many],
    settings,
    logoPath: null,
    options: DEFAULT_PDF_OPTIONS
  })
  assert(pdf.subarray(0, 5).toString('ascii') === '%PDF-', 'el archivo generado no es un PDF')
  assert(pdf.length > 5000, 'el PDF quedó demasiado chico')

  const mobile = await renderCatalog({
    products: [baseProduct],
    settings,
    logoPath: null,
    options: DEFAULT_PDF_OPTIONS,
    layout: 'mobile'
  })
  assert(mobile.subarray(0, 5).toString('ascii') === '%PDF-', 'el PDF de celular no se generó')

  const empty = await renderCatalog({
    products: [],
    settings,
    logoPath: null,
    options: DEFAULT_PDF_OPTIONS
  })
  assert(empty.subarray(0, 5).toString('ascii') === '%PDF-', 'el PDF vacío no se generó')

  const outDir = path.join(process.cwd(), 'scripts', '.tmp')
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'catalogo.pdf'), pdf)
  console.log(`OK ${pdf.length} bytes`)
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
