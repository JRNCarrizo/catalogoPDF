import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { BackupFile, PdfOptions, Product, ProductInput, Settings } from '@shared/types'
import { photoFile, photosDir, pngFromBase64, pngWithoutWhiteBackdrop, removePhoto } from './images'
import { renderCatalog } from './pdf'
import { copyFileToClipboard, openWhatsapp } from './share'
import { openStore, type Store } from './store'
import {
  checkForUpdate,
  currentVersion,
  downloadUpdate,
  installDownloaded,
  readPackagedUpdateUrl,
  resolveUpdateUrl
} from './updater'

let store: Store
let mainWindow: BrowserWindow | null = null

function brandDir(): string {
  return path.join(app.getPath('userData'), 'brand')
}

function logoAbsolute(logoFile: string): string | null {
  if (!logoFile) return null
  const filename = path.basename(logoFile)
  if (filename !== logoFile) return null
  const full = path.join(brandDir(), filename)
  return fs.existsSync(full) ? full : null
}

function productImages(products: Product[]): Record<string, string> {
  const images: Record<string, string> = {}
  for (const product of products) {
    const file = photoFile(product.imageFile)
    if (!file || !fs.existsSync(file)) continue
    images[product.id] = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`
  }
  return images
}

function logoDataUrl(logoFile: string): string | null {
  const full = logoAbsolute(logoFile)
  if (!full) return null
  const extension = path.extname(full).toLowerCase()
  const mime = extension === '.png' ? 'image/png' : 'image/jpeg'
  const data = fs.readFileSync(full).toString('base64')
  return `data:${mime};base64,${data}`
}

function state() {
  const data = store.load()
  return {
    products: data.products,
    settings: data.settings,
    logoDataUrl: logoDataUrl(data.settings.logoFile),
    productImages: productImages(data.products),
    version: currentVersion(),
    updateUrl: resolveUpdateUrl(),
    packagedUpdateUrl: readPackagedUpdateUrl()
  }
}

function devIcon(): string | undefined {
  const candidates = [path.join(process.cwd(), 'build', 'icon.png'), path.join(app.getAppPath(), 'build', 'icon.png')]
  return candidates.find((file) => fs.existsSync(file))
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1040,
    minHeight: 700,
    title: 'Vinoteca',
    backgroundColor: '#F3EDE6',
    autoHideMenuBar: true,
    show: false,
    icon: devIcon(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('mailto:')) {
      event.preventDefault()
      void shell.openExternal(url)
      return
    }
    const devAllowed = !app.isPackaged && (url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1'))
    if (!url.startsWith('file:') && !devAllowed) event.preventDefault()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc() {
  ipcMain.handle('state:get', () => state())
  ipcMain.handle('app:version', () => currentVersion())

  ipcMain.handle('product:save', (_event, input: ProductInput) => {
    const data = store.load()
    const existing = input.id ? data.products.find((product) => product.id === input.id) : undefined
    let id = existing?.id ?? ''
    let imageFile = existing?.imageFile ?? ''
    if (input.imagePngBase64 === null) {
      removePhoto(imageFile)
      imageFile = ''
    } else if (typeof input.imagePngBase64 === 'string' && input.imagePngBase64.trim()) {
      if (!id) id = randomUUID()
      const bytes = pngFromBase64(input.imagePngBase64)
      fs.mkdirSync(photosDir(), { recursive: true })
      removePhoto(imageFile)
      imageFile = `${id}.png`
      const destination = photoFile(imageFile)
      if (!destination) throw new Error('No se pudo guardar la foto.')
      fs.writeFileSync(destination, bytes)
    }
    store.saveProduct({ ...input, id: id || undefined, imageFile })
    return state()
  })

  ipcMain.handle('product:delete', (_event, id: string) => {
    if (typeof id !== 'string' || !id) throw new Error('No se indicó qué vino borrar.')
    const existing = store.load().products.find((product) => product.id === id)
    store.deleteProduct(id)
    if (existing?.imageFile) removePhoto(existing.imageFile)
    return state()
  })

  ipcMain.handle('samples:clear', () => {
    const samples = store.load().products.filter((product) => product.sample)
    store.clearSamples()
    for (const product of samples) removePhoto(product.imageFile)
    return state()
  })

  ipcMain.handle('settings:save', (_event, input: Settings) => {
    store.saveSettings({ ...input, updateManifestUrl: '' })
    return state()
  })

  ipcMain.handle('window:setTitle', (event, title: string) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const name = typeof title === 'string' ? title.trim() : ''
    window?.setTitle(name ? `${name} — Vinoteca` : 'Vinoteca')
  })

  ipcMain.handle('logo:pick', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const picked = await dialog.showOpenDialog(window!, {
      title: 'Elegir logo',
      properties: ['openFile'],
      filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg'] }]
    })
    if (picked.canceled || !picked.filePaths[0]) return state()
    const source = picked.filePaths[0]
    const stat = fs.statSync(source)
    if (stat.size > 2 * 1024 * 1024) throw new Error('El logo tiene que pesar menos de 2 MB.')
    const extension = path.extname(source).toLowerCase()
    if (!['.png', '.jpg', '.jpeg'].includes(extension)) throw new Error('Usá una imagen PNG o JPG.')
    const png = pngWithoutWhiteBackdrop(source)
    fs.mkdirSync(brandDir(), { recursive: true })
    for (const file of fs.readdirSync(brandDir())) {
      if (file.startsWith('logo')) fs.rmSync(path.join(brandDir(), file))
    }
    const filename = 'logo.png'
    fs.writeFileSync(path.join(brandDir(), filename), png)
    const data = store.load()
    store.saveSettings({ ...data.settings, logoFile: filename })
    return state()
  })

  ipcMain.handle('image:prepare', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const picked = await dialog.showOpenDialog(window!, {
      title: 'Elegir foto del vino',
      properties: ['openFile'],
      filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg'] }]
    })
    if (picked.canceled || !picked.filePaths[0]) return null
    const source = picked.filePaths[0]
    const stat = fs.statSync(source)
    if (stat.size > 2 * 1024 * 1024) throw new Error('La foto tiene que pesar menos de 2 MB.')
    const extension = path.extname(source).toLowerCase()
    if (!['.png', '.jpg', '.jpeg'].includes(extension)) throw new Error('Usá una imagen PNG o JPG.')
    return { pngBase64: pngWithoutWhiteBackdrop(source).toString('base64') }
  })

  ipcMain.handle('logo:clear', () => {
    const directory = brandDir()
    if (fs.existsSync(directory)) {
      for (const file of fs.readdirSync(directory)) {
        if (file.startsWith('logo')) fs.rmSync(path.join(directory, file))
      }
    }
    const data = store.load()
    store.saveSettings({ ...data.settings, logoFile: '' })
    return state()
  })

  ipcMain.handle('pdf:render', async (_event, options: PdfOptions) => {
    const data = store.load()
    const buffer = await renderCatalog({
      products: data.products,
      settings: data.settings,
      logoPath: logoAbsolute(data.settings.logoFile),
      photoFor: (product) => {
        const file = photoFile(product.imageFile)
        return file && fs.existsSync(file) ? file : null
      },
      options
    })
    return buffer.toString('base64')
  })

  ipcMain.handle('pdf:save', async (event, base64: string) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const data = store.load()
    const slug = data.settings.businessName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'catalogo'
    const date = new Date().toISOString().slice(0, 10)
    const picked = await dialog.showSaveDialog(window!, {
      title: 'Guardar catálogo',
      defaultPath: path.join(app.getPath('documents'), `${slug}-${date}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (picked.canceled || !picked.filePath) return { saved: false, filePath: '' }
    const filePath = picked.filePath.toLowerCase().endsWith('.pdf') ? picked.filePath : `${picked.filePath}.pdf`
    fs.writeFileSync(filePath, Buffer.from(base64, 'base64'))
    shell.showItemInFolder(filePath)
    return { saved: true, filePath }
  })

  ipcMain.handle('pdf:whatsapp', async (_event, options: PdfOptions) => {
    const data = store.load()
    const bytes = await renderCatalog({
      products: data.products,
      settings: data.settings,
      logoPath: logoAbsolute(data.settings.logoFile),
      photoFor: (product) => {
        const file = photoFile(product.imageFile)
        return file && fs.existsSync(file) ? file : null
      },
      options: {
        onlyPublished: options?.onlyPublished !== false,
        onlyInStock: options?.onlyInStock !== false,
        includeDescription: options?.includeDescription !== false,
        includeImages: options?.includeImages !== false,
        groupByType: options?.groupByType !== false
      },
      layout: 'mobile'
    })
    const slug =
      data.settings.businessName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'catalogo'
    const filePath = path.join(app.getPath('temp'), `${slug}-movil-${new Date().toISOString().slice(0, 10)}.pdf`)
    fs.writeFileSync(filePath, bytes)
    await copyFileToClipboard(filePath)
    const name = data.settings.businessName.trim() || 'Vinoteca'
    const opened = await openWhatsapp(`${name}: te paso la lista de precios.`)
    return { opened }
  })

  ipcMain.handle('backup:export', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const picked = await dialog.showSaveDialog(window!, {
      title: 'Exportar respaldo',
      defaultPath: path.join(app.getPath('documents'), 'vinoteca-respaldo.json'),
      filters: [{ name: 'Respaldo Vinoteca', extensions: ['json'] }]
    })
    if (picked.canceled || !picked.filePath) return { saved: false }
    const data = store.load()
    const logo = logoAbsolute(data.settings.logoFile)
    const backup: BackupFile = {
      format: 1,
      exportedAt: new Date().toISOString(),
      products: data.products,
      settings: data.settings,
      logo: logo
        ? { filename: path.basename(logo), dataBase64: fs.readFileSync(logo).toString('base64') }
        : null,
      images: data.products.flatMap((product) => {
        const file = photoFile(product.imageFile)
        if (!file || !fs.existsSync(file)) return []
        return [{ id: product.id, dataBase64: fs.readFileSync(file).toString('base64') }]
      })
    }
    const filePath = picked.filePath.toLowerCase().endsWith('.json') ? picked.filePath : `${picked.filePath}.json`
    fs.writeFileSync(filePath, JSON.stringify(backup, null, 2), 'utf8')
    return { saved: true, filePath }
  })

  ipcMain.handle('backup:import', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const picked = await dialog.showOpenDialog(window!, {
      title: 'Importar respaldo',
      properties: ['openFile'],
      filters: [{ name: 'Respaldo Vinoteca', extensions: ['json'] }]
    })
    if (picked.canceled || !picked.filePaths[0]) return state()
    let parsed: Partial<BackupFile>
    try {
      parsed = JSON.parse(fs.readFileSync(picked.filePaths[0], 'utf8')) as Partial<BackupFile>
    } catch {
      throw new Error('Ese archivo no es un respaldo de Vinoteca.')
    }
    if (parsed.format !== 1 || !Array.isArray(parsed.products) || !parsed.settings) {
      throw new Error('Ese archivo no es un respaldo de Vinoteca.')
    }
    const bundled = new Map(
      (Array.isArray(parsed.images) ? parsed.images : [])
        .filter((image) => image && /^[a-zA-Z0-9-]{8,80}$/.test(image.id) && typeof image.dataBase64 === 'string')
        .map((image) => [image.id, image.dataBase64])
    )
    fs.mkdirSync(photosDir(), { recursive: true })
    for (const file of fs.readdirSync(photosDir())) {
      if (file.endsWith('.png')) fs.rmSync(path.join(photosDir(), file))
    }
    const products = (parsed.products as Product[]).map((product) => {
      const payload = bundled.get(product.id)
      if (!payload) return { ...product, imageFile: '' }
      try {
        fs.writeFileSync(path.join(photosDir(), `${product.id}.png`), pngFromBase64(payload))
        return { ...product, imageFile: `${product.id}.png` }
      } catch {
        return { ...product, imageFile: '' }
      }
    })
    store.replaceAll(products, parsed.settings)
    fs.mkdirSync(brandDir(), { recursive: true })
    for (const file of fs.existsSync(brandDir()) ? fs.readdirSync(brandDir()) : []) {
      if (file.startsWith('logo')) fs.rmSync(path.join(brandDir(), file))
    }
    if (parsed.logo?.filename && parsed.logo.dataBase64) {
      const extension = path.extname(path.basename(parsed.logo.filename)).toLowerCase()
      if (['.png', '.jpg', '.jpeg'].includes(extension)) {
        const stored = `logo${extension === '.jpeg' ? '.jpg' : extension}`
        fs.writeFileSync(path.join(brandDir(), stored), Buffer.from(parsed.logo.dataBase64, 'base64'))
        const data = store.load()
        store.saveSettings({ ...data.settings, logoFile: stored })
      }
    } else {
      const data = store.load()
      store.saveSettings({ ...data.settings, logoFile: '' })
    }
    return state()
  })

  ipcMain.handle('update:check', () => checkForUpdate())

  ipcMain.handle('update:download', async (event) => {
    await downloadUpdate((percent) => {
      event.sender.send('update:progress', percent)
    })
    return { ok: true }
  })

  ipcMain.handle('update:install', () => {
    installDownloaded()
    return { ok: true }
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    app.setAppUserModelId('com.catalogopdf.vinoteca')
    store = openStore(path.join(app.getPath('userData'), 'vinoteca.json'))
    registerIpc()
    createWindow()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
