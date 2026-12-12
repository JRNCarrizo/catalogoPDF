import { contextBridge, ipcRenderer } from 'electron'
import type { AppState, PdfOptions, ProductInput, Settings, UpdateCheckResult } from '@shared/types'

const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('state:get'),
  saveProduct: (input: ProductInput): Promise<AppState> => ipcRenderer.invoke('product:save', input),
  deleteProduct: (id: string): Promise<AppState> => ipcRenderer.invoke('product:delete', id),
  clearSamples: (): Promise<AppState> => ipcRenderer.invoke('samples:clear'),
  saveSettings: (input: Settings): Promise<AppState> => ipcRenderer.invoke('settings:save', input),
  setTitle: (title: string): Promise<void> => ipcRenderer.invoke('window:setTitle', title),
  pickLogo: (): Promise<AppState> => ipcRenderer.invoke('logo:pick'),
  clearLogo: (): Promise<AppState> => ipcRenderer.invoke('logo:clear'),
  prepareImage: (): Promise<{ pngBase64: string } | null> => ipcRenderer.invoke('image:prepare'),
  renderPdf: (options: PdfOptions): Promise<string> => ipcRenderer.invoke('pdf:render', options),
  savePdf: (base64: string): Promise<{ saved: boolean; filePath: string }> => ipcRenderer.invoke('pdf:save', base64),
  sharePdfWhatsapp: (options: PdfOptions): Promise<{ opened: 'app' | 'web' }> => ipcRenderer.invoke('pdf:whatsapp', options),
  exportBackup: (): Promise<{ saved: boolean; filePath?: string }> => ipcRenderer.invoke('backup:export'),
  importBackup: (): Promise<AppState> => ipcRenderer.invoke('backup:import'),
  checkUpdate: (): Promise<UpdateCheckResult> => ipcRenderer.invoke('update:check'),
  downloadUpdate: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('update:download'),
  installUpdate: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (callback: (percent: number) => void) => {
    ipcRenderer.removeAllListeners('update:progress')
    ipcRenderer.on('update:progress', (_event, percent: number) => callback(percent))
  }
}

contextBridge.exposeInMainWorld('vinoteca', api)

export type VinotecaApi = typeof api
