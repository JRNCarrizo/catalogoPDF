import { app } from 'electron'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { UpdateCheckResult } from '@shared/types'
import { isHttpUrl, isNewerVersion, parseUpdateFeed } from '@shared/format'

let downloadedFile = ''

export function readPackagedUpdateUrl(): string {
  const candidates = [
    path.join(process.resourcesPath, 'update.config.json'),
    path.join(app.getAppPath(), 'update.config.json'),
    path.join(process.cwd(), 'update.config.json')
  ]
  for (const file of candidates) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { updateManifestUrl?: unknown }
      if (typeof parsed.updateManifestUrl === 'string' && parsed.updateManifestUrl.trim()) {
        return parsed.updateManifestUrl.trim()
      }
    } catch {
      // Probá el siguiente lugar donde puede estar la configuración.
    }
  }
  return ''
}

export function resolveUpdateUrl(settingsUrl: string): string {
  const override = settingsUrl.trim()
  if (override) return override
  return readPackagedUpdateUrl()
}

export function currentVersion(): string {
  if (app.isPackaged) return app.getVersion()
  const candidates = [
    path.join(app.getAppPath(), 'package.json'),
    path.join(process.cwd(), 'package.json')
  ]
  for (const file of candidates) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { version?: string }
      if (parsed.version) return parsed.version
    } catch {
      // Seguimos buscando.
    }
  }
  return app.getVersion()
}

async function fetchManifest(url: string): Promise<{ version: string; url: string; notes: string }> {
  if (!isHttpUrl(url)) {
    throw new Error('La dirección de actualizaciones tiene que empezar con http:// o https://')
  }
  const github = url.includes('api.github.com')
  const target = new URL(url)
  if (!github) target.searchParams.set('t', Date.now().toString())
  const response = await fetch(target, {
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: github ? 'application/vnd.github+json' : 'application/json',
      'User-Agent': `Vinoteca/${currentVersion()}`,
      'Cache-Control': 'no-cache',
      ...(github ? { 'X-GitHub-Api-Version': '2022-11-28' } : {})
    }
  })
  if (response.status === 404) {
    throw new Error('Todavía no hay una versión publicada en los releases.')
  }
  if (!response.ok) {
    throw new Error(`No se pudo leer la actualización (respuesta ${response.status}).`)
  }
  return parseUpdateFeed(await response.json())
}

export async function checkForUpdate(settingsUrl: string): Promise<UpdateCheckResult> {
  const current = currentVersion()
  const manifestUrl = resolveUpdateUrl(settingsUrl)
  if (!manifestUrl) {
    return {
      available: false,
      current,
      error: 'Todavía no hay una dirección de actualizaciones.'
    }
  }
  try {
    const manifest = await fetchManifest(manifestUrl)
    return {
      available: isNewerVersion(manifest.version, current),
      current,
      latest: manifest.version,
      notes: manifest.notes,
      url: manifest.url
    }
  } catch (error) {
    return {
      available: false,
      current,
      error: error instanceof Error ? error.message : 'No se pudo buscar la actualización.'
    }
  }
}

function request(url: string): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const library = url.startsWith('https:') ? https : http
    const req = library.get(
      url,
      {
        headers: { 'User-Agent': `Vinoteca/${currentVersion()}` },
        timeout: 30000
      },
      (response) => resolve(response)
    )
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy(new Error('La descarga tardó demasiado en empezar.'))
    })
  })
}

async function downloadFile(
  url: string,
  destination: string,
  onProgress: (percent: number) => void,
  redirects = 0
): Promise<void> {
  if (redirects > 5) throw new Error('El enlace de descarga redirigió demasiadas veces.')
  const response = await request(url)
  const status = response.statusCode ?? 0
  const location = response.headers.location
  if (status >= 300 && status < 400 && location) {
    response.resume()
    await downloadFile(new URL(location, url).href, destination, onProgress, redirects + 1)
    return
  }
  if (status !== 200) {
    response.resume()
    throw new Error(`No se pudo descargar el instalador (respuesta ${status}).`)
  }
  const total = Number(response.headers['content-length'] || 0)
  await new Promise<void>((resolve, reject) => {
    let received = 0
    const file = fs.createWriteStream(destination)
    response.on('data', (chunk: Buffer) => {
      received += chunk.length
      if (total > 0) onProgress(Math.min(100, Math.round((received / total) * 100)))
    })
    response.on('error', reject)
    file.on('error', reject)
    file.on('finish', () => file.close(() => resolve()))
    response.pipe(file)
  })
  if (fs.statSync(destination).size < 100000) {
    throw new Error('El archivo descargado no parece un instalador. Revisá que el enlace baje el .exe directo.')
  }
}

function assertWindowsInstaller(file: string) {
  const header = Buffer.alloc(2)
  const handle = fs.openSync(file, 'r')
  try {
    fs.readSync(handle, header, 0, 2, 0)
  } finally {
    fs.closeSync(handle)
  }
  if (header.toString('ascii') !== 'MZ' || fs.statSync(file).size < 100000) {
    fs.rmSync(file, { force: true })
    throw new Error('El archivo descargado no es un instalador. El enlace tiene que bajar el .exe directo, sin abrir una página.')
  }
}

export async function downloadUpdate(settingsUrl: string, onProgress: (percent: number) => void): Promise<string> {
  const found = await checkForUpdate(settingsUrl)
  if (!found.available || !found.url || !found.latest) {
    throw new Error(found.error || 'No hay una actualización para descargar.')
  }
  const destination = path.join(app.getPath('temp'), `Vinoteca-Setup-${found.latest}.exe`)
  if (fs.existsSync(destination)) fs.rmSync(destination)
  await downloadFile(found.url, destination, onProgress)
  assertWindowsInstaller(destination)
  downloadedFile = destination
  onProgress(100)
  return destination
}

export function installDownloaded(): void {
  if (!downloadedFile || !fs.existsSync(downloadedFile)) {
    throw new Error('Primero descargá la actualización.')
  }
  const installer = downloadedFile
  const child = spawn(installer, [], { detached: true, stdio: 'ignore' })
  child.unref()
  app.exit(0)
}
