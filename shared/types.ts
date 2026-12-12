export type WineType = 'tinto' | 'blanco' | 'rosado' | 'espumante' | 'dulce' | 'otro'

export interface Product {
  id: string
  name: string
  winery: string
  varietal: string
  type: WineType
  vintage: string
  volumeMl: number
  price: number
  stock: number
  description: string
  published: boolean
  sample: boolean
  imageFile: string
  createdAt: string
  updatedAt: string
}

export interface Settings {
  businessName: string
  tagline: string
  catalogTitle: string
  phone: string
  whatsapp: string
  email: string
  city: string
  primaryColor: string
  accentColor: string
  logoFile: string
  currency: string
  updateManifestUrl: string
}

export interface PdfOptions {
  onlyPublished: boolean
  onlyInStock: boolean
  includeDescription: boolean
  includeImages: boolean
  groupByType: boolean
}

export interface AppState {
  products: Product[]
  settings: Settings
  logoDataUrl: string | null
  productImages: Record<string, string>
  version: string
  updateUrl: string
  packagedUpdateUrl: string
}

export interface UpdateCheckResult {
  available: boolean
  current: string
  latest?: string
  notes?: string
  url?: string
  error?: string
}

export interface BackupFile {
  format: 1
  exportedAt: string
  products: Product[]
  settings: Settings
  logo: { filename: string; dataBase64: string } | null
  images?: { id: string; dataBase64: string }[] | null
}

export const WINE_TYPES: { id: WineType; label: string; plural: string }[] = [
  { id: 'tinto', label: 'Tinto', plural: 'Tintos' },
  { id: 'blanco', label: 'Blanco', plural: 'Blancos' },
  { id: 'rosado', label: 'Rosado', plural: 'Rosados' },
  { id: 'espumante', label: 'Espumante', plural: 'Espumantes' },
  { id: 'dulce', label: 'Dulce', plural: 'Dulces' },
  { id: 'otro', label: 'Otro', plural: 'Otros' }
]

export const DEFAULT_SETTINGS: Settings = {
  businessName: 'Mi vinoteca',
  tagline: 'Vinos seleccionados',
  catalogTitle: 'Lista de precios',
  phone: '',
  whatsapp: '',
  email: '',
  city: '',
  primaryColor: '#722F37',
  accentColor: '#A68456',
  logoFile: '',
  currency: 'ARS',
  updateManifestUrl: ''
}

export const DEFAULT_PDF_OPTIONS: PdfOptions = {
  onlyPublished: true,
  onlyInStock: true,
  includeDescription: true,
  includeImages: true,
  groupByType: true
}

export const COLOR_PRESETS: { id: string; name: string; primary: string; accent: string }[] = [
  { id: 'malbec', name: 'Malbec', primary: '#722F37', accent: '#A68456' },
  { id: 'cosecha', name: 'Cosecha', primary: '#1F4D3A', accent: '#C6A15B' },
  { id: 'tinta', name: 'Tinta', primary: '#2C2422', accent: '#B5684C' },
  { id: 'rio', name: 'Río', primary: '#1E3A4C', accent: '#C4A574' },
  { id: 'rosado', name: 'Rosado', primary: '#8C3A4B', accent: '#D7A3A3' }
]

export type ProductInput = {
  id?: string
  name: string
  winery: string
  varietal: string
  type: WineType
  vintage: string
  volumeMl: number
  price: number
  stock: number
  description: string
  published: boolean
  sample?: boolean
  imageFile?: string
  imagePngBase64?: string | null
}
