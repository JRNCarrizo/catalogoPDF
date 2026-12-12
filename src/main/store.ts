import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Product, ProductInput, Settings, WineType } from '@shared/types'
import { DEFAULT_SETTINGS, WINE_TYPES } from '@shared/types'
import { normalizeHex } from '@shared/color'

interface FileData {
  products: Product[]
  settings: Settings
}

const WINE_TYPE_IDS = new Set(WINE_TYPES.map((type) => type.id))

function clip(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function asType(value: unknown): WineType {
  return typeof value === 'string' && WINE_TYPE_IDS.has(value as WineType) ? (value as WineType) : 'otro'
}

function normalizeSettings(raw: Partial<Settings> | undefined): Settings {
  const source = raw ?? {}
  return {
    businessName: clip(source.businessName, 80) || DEFAULT_SETTINGS.businessName,
    tagline: clip(source.tagline, 120),
    catalogTitle: clip(source.catalogTitle, 60) || DEFAULT_SETTINGS.catalogTitle,
    phone: clip(source.phone, 40),
    whatsapp: clip(source.whatsapp, 40),
    email: clip(source.email, 80),
    city: clip(source.city, 80),
    primaryColor: normalizeHex(clip(source.primaryColor, 7), DEFAULT_SETTINGS.primaryColor),
    accentColor: normalizeHex(clip(source.accentColor, 7), DEFAULT_SETTINGS.accentColor),
    logoFile: path.basename(clip(source.logoFile, 120)),
    currency: /^[A-Z]{3}$/.test(clip(source.currency, 3).toUpperCase())
      ? clip(source.currency, 3).toUpperCase()
      : 'ARS',
    updateManifestUrl: clip(source.updateManifestUrl, 500)
  }
}

function normalizeProduct(raw: Partial<Product> | undefined): Product | null {
  if (!raw) return null
  const name = clip(raw.name, 120)
  if (!name) return null
  const price = typeof raw.price === 'number' && Number.isFinite(raw.price) ? Math.max(0, raw.price) : 0
  const stock = typeof raw.stock === 'number' && Number.isFinite(raw.stock) ? Math.max(0, Math.round(raw.stock)) : 0
  const volumeMl =
    typeof raw.volumeMl === 'number' && Number.isFinite(raw.volumeMl) && raw.volumeMl > 0
      ? Math.round(raw.volumeMl)
      : 750
  const now = new Date().toISOString()
  return {
    id: clip(raw.id, 80) || randomUUID(),
    name,
    winery: clip(raw.winery, 120),
    varietal: clip(raw.varietal, 120),
    type: asType(raw.type),
    vintage: clip(raw.vintage, 20),
    volumeMl,
    price: Math.round(price * 100) / 100,
    stock,
    description: clip(raw.description, 600),
    published: raw.published !== false,
    sample: raw.sample === true,
    imageFile: imageName(raw.imageFile),
    createdAt: clip(raw.createdAt, 40) || now,
    updatedAt: clip(raw.updatedAt, 40) || now
  }
}

function imageName(value: unknown): string {
  const base = path.basename(clip(value, 90))
  return /^[a-zA-Z0-9-]{8,80}\.png$/.test(base) ? base : ''
}

function sampleProducts(): Product[] {
  const now = new Date().toISOString()
  const rows: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'imageFile'>[] = [
    {
      name: 'Malbec Reserva',
      winery: 'Bodega del Alto',
      varietal: 'Malbec',
      type: 'tinto',
      vintage: '2021',
      volumeMl: 750,
      price: 8500,
      stock: 12,
      description: 'Fruta madura, violetas y un final largo.',
      published: true,
      sample: true
    },
    {
      name: 'Cabernet Franc',
      winery: 'Finca Los Álamos',
      varietal: 'Cabernet Franc',
      type: 'tinto',
      vintage: '2022',
      volumeMl: 750,
      price: 9200,
      stock: 6,
      description: 'Pimiento, cereza negra y taninos firmes.',
      published: true,
      sample: true
    },
    {
      name: 'Chardonnay',
      winery: 'Casa del Río',
      varietal: 'Chardonnay',
      type: 'blanco',
      vintage: '2023',
      volumeMl: 750,
      price: 7800,
      stock: 8,
      description: 'Manzana, miel y una nota suave de roble.',
      published: true,
      sample: true
    },
    {
      name: 'Extra Brut',
      winery: 'Bodega del Alto',
      varietal: 'Pinot Noir / Chardonnay',
      type: 'espumante',
      vintage: 'NV',
      volumeMl: 750,
      price: 11000,
      stock: 4,
      description: 'Burbuja fina y final seco.',
      published: true,
      sample: true
    }
  ]
  return rows.map((row) => ({ ...row, imageFile: '', id: randomUUID(), createdAt: now, updatedAt: now }))
}

function writeAtomic(file: string, data: FileData) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(temporary, file)
}

export interface Store {
  load(): FileData
  saveProduct(input: ProductInput): Product
  deleteProduct(id: string): void
  saveSettings(input: Settings): Settings
  replaceAll(products: Product[], settings: Settings): FileData
  clearSamples(): number
}

export function openStore(file: string): Store {
  function load(): FileData {
    if (!fs.existsSync(file)) {
      const created = { products: sampleProducts(), settings: { ...DEFAULT_SETTINGS } }
      writeAtomic(file, created)
      return created
    }
    let parsed: Partial<FileData>
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<FileData>
    } catch {
      parsed = {}
    }
    const products = Array.isArray(parsed.products)
      ? parsed.products.map((item) => normalizeProduct(item)).filter((item): item is Product => item !== null)
      : []
    return { products, settings: normalizeSettings(parsed.settings) }
  }

  function persist(data: FileData) {
    writeAtomic(file, data)
  }

  return {
    load,
    saveProduct(input) {
      const data = load()
      const name = input.name.trim()
      if (!name) throw new Error('El vino necesita un nombre.')
      if (!Number.isFinite(input.price) || input.price < 0) throw new Error('El precio no es válido.')
      if (!Number.isInteger(input.stock) || input.stock < 0) {
        throw new Error('El stock tiene que ser un número entero, cero o más.')
      }
      if (!Number.isFinite(input.volumeMl) || input.volumeMl <= 0) throw new Error('El volumen no es válido.')
      const now = new Date().toISOString()
      const existing = input.id ? data.products.find((product) => product.id === input.id) : undefined
      const product = normalizeProduct({
        id: existing?.id ?? input.id ?? randomUUID(),
        name,
        winery: input.winery,
        varietal: input.varietal,
        type: input.type,
        vintage: input.vintage,
        volumeMl: input.volumeMl,
        price: input.price,
        stock: input.stock,
        description: input.description,
        published: input.published,
        sample: existing ? input.sample === true && existing.sample : false,
        imageFile: input.imageFile !== undefined ? input.imageFile : existing?.imageFile,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      })
      if (!product) throw new Error('No se pudo guardar el vino.')
      data.products = existing
        ? data.products.map((item) => (item.id === product.id ? product : item))
        : [product, ...data.products]
      persist(data)
      return product
    },
    deleteProduct(id) {
      const data = load()
      data.products = data.products.filter((product) => product.id !== id)
      persist(data)
    },
    saveSettings(input) {
      const data = load()
      const settings = normalizeSettings(input)
      if (!settings.businessName) settings.businessName = DEFAULT_SETTINGS.businessName
      data.settings = settings
      persist(data)
      return settings
    },
    replaceAll(products, settings) {
      const next = {
        products: products.map((product) => normalizeProduct(product)).filter((product): product is Product => product !== null),
        settings: normalizeSettings(settings)
      }
      persist(next)
      return next
    },
    clearSamples() {
      const data = load()
      const before = data.products.length
      data.products = data.products.filter((product) => !product.sample)
      persist(data)
      return before - data.products.length
    }
  }
}
