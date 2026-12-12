/// <reference types="vite/client" />

import type { AppState, PdfOptions, ProductInput, Settings, UpdateCheckResult } from '@shared/types'

export interface VinotecaApi {
  getState: () => Promise<AppState>
  saveProduct: (input: ProductInput) => Promise<AppState>
  deleteProduct: (id: string) => Promise<AppState>
  clearSamples: () => Promise<AppState>
  saveSettings: (input: Settings) => Promise<AppState>
  setTitle: (title: string) => Promise<void>
  pickLogo: () => Promise<AppState>
  clearLogo: () => Promise<AppState>
  prepareImage: () => Promise<{ pngBase64: string } | null>
  renderPdf: (options: PdfOptions) => Promise<string>
  savePdf: (base64: string) => Promise<{ saved: boolean; filePath: string }>
  sharePdfWhatsapp: (options: PdfOptions) => Promise<{ opened: 'app' | 'web' }>
  exportBackup: () => Promise<{ saved: boolean; filePath?: string }>
  importBackup: () => Promise<AppState>
  checkUpdate: () => Promise<UpdateCheckResult>
  downloadUpdate: () => Promise<{ ok: boolean }>
  installUpdate: () => Promise<{ ok: boolean }>
  onUpdateProgress: (callback: (percent: number) => void) => void
}

declare global {
  interface Window {
    vinoteca: VinotecaApi
  }
}
