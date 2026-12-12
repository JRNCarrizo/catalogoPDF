import type { PdfOptions, Product, WineType } from './types'
import { WINE_TYPES } from './types'

export function formatMoney(value: number, currency = 'ARS'): string {
  const digits = Number.isInteger(value) ? 0 : 2
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value)
  } catch {
    const formatted = new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value)
    return `$ ${formatted}`
  }
}

export function formatVolume(ml: number): string {
  if (!Number.isFinite(ml) || ml <= 0) return ''
  if (ml >= 1000 && ml % 100 === 0) {
    const liters = ml / 1000
    return `${liters.toLocaleString('es-AR', { maximumFractionDigits: 2 })} L`
  }
  return `${Math.round(ml)} ml`
}

export function parseMoney(input: string): number {
  const raw = input.trim().replace(/\s/g, '')
  if (!raw) return Number.NaN
  if (raw.includes(',')) {
    return Number(raw.replace(/\./g, '').replace(',', '.'))
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
    return Number(raw.replace(/\./g, ''))
  }
  return Number(raw)
}

export function parseInteger(input: string): number {
  const raw = input.trim().replace(/\./g, '').replace(',', '')
  if (!/^\d+$/.test(raw)) return Number.NaN
  return Number(raw)
}

export function wineLabel(type: WineType, plural = false): string {
  const found = WINE_TYPES.find((item) => item.id === type)
  if (!found) return plural ? 'Otros' : 'Otro'
  return plural ? found.plural : found.label
}

export function selectProducts(products: Product[], options: PdfOptions): Product[] {
  return products
    .filter((product) => (options.onlyPublished ? product.published : true))
    .filter((product) => (options.onlyInStock ? product.stock > 0 : true))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
}

export function groupProducts(
  products: Product[],
  groupByType: boolean
): { key: string; label: string; items: Product[] }[] {
  if (!groupByType) return [{ key: 'all', label: '', items: products }]
  return WINE_TYPES.flatMap((type) => {
    const items = products.filter((product) => product.type === type.id)
    return items.length ? [{ key: type.id, label: type.plural, items }] : []
  })
}

export function productMeta(product: Product): string {
  return [product.winery, product.varietal, product.vintage, formatVolume(product.volumeMl)]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ')
}

export function isNewerVersion(latest: string, current: string): boolean {
  const parse = (value: string) =>
    value
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const match = part.match(/^\d+/)
        return match ? Number(match[0]) : 0
      })
  const left = parse(latest)
  const right = parse(current)
  const length = Math.max(left.length, right.length, 3)
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0)
    if (diff !== 0) return diff > 0
  }
  return false
}

export function parseUpdateFeed(data: unknown): { version: string; url: string; notes: string } {
  if (!data || typeof data !== 'object') {
    throw new Error('El archivo de actualizaciones no tiene el formato esperado.')
  }
  const record = data as Record<string, unknown>
  if (typeof record.tag_name === 'string' || Array.isArray(record.assets)) {
    return parseGithubRelease(record)
  }
  if (typeof record.message === 'string' && typeof record.version !== 'string') {
    throw new Error('Todavía no hay una versión publicada en los releases.')
  }
  return parseManifest(data)
}

function parseGithubRelease(record: Record<string, unknown>): { version: string; url: string; notes: string } {
  const tag = typeof record.tag_name === 'string' ? record.tag_name.trim().replace(/^v/i, '') : ''
  const assets = Array.isArray(record.assets) ? record.assets : []
  const exe = assets.find((asset) => {
    if (!asset || typeof asset !== 'object') return false
    const item = asset as Record<string, unknown>
    const name = typeof item.name === 'string' ? item.name.toLowerCase() : ''
    const download = typeof item.browser_download_url === 'string' ? item.browser_download_url : ''
    return name.endsWith('.exe') && download.startsWith('https://')
  }) as Record<string, unknown> | undefined
  const notes = typeof record.body === 'string' ? record.body.trim().slice(0, 1000) : ''
  if (!exe || typeof exe.browser_download_url !== 'string') {
    throw new Error('El release no incluye el instalador .exe.')
  }
  return parseManifest({ version: tag, url: exe.browser_download_url, notes })
}

export function parseManifest(data: unknown): { version: string; url: string; notes: string } {
  if (!data || typeof data !== 'object') {
    throw new Error('El archivo de actualizaciones no tiene el formato esperado.')
  }
  const record = data as Record<string, unknown>
  const version = typeof record.version === 'string' ? record.version.trim() : ''
  const url = typeof record.url === 'string' ? record.url.trim() : ''
  const notes = typeof record.notes === 'string' ? record.notes.trim().slice(0, 1000) : ''
  if (!/^\d+(\.\d+){1,3}$/.test(version)) {
    throw new Error('La versión publicada no es válida. Usá números, por ejemplo 1.0.1.')
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('El enlace del instalador no es una dirección válida.')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('El enlace del instalador tiene que empezar con http:// o https://')
  }
  if (!parsed.pathname.toLowerCase().endsWith('.exe')) {
    throw new Error('El enlace tiene que apuntar directo al instalador .exe.')
  }
  return { version, url, notes }
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}
