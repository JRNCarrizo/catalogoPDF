import type { Settings } from '@shared/types'
import { onColor, sidebarColor, softColor } from '@shared/color'

export function applyBrand(settings: Pick<Settings, 'primaryColor' | 'accentColor'>): void {
  const root = document.documentElement
  root.style.setProperty('--primary', settings.primaryColor)
  root.style.setProperty('--accent', settings.accentColor)
  root.style.setProperty('--on-primary', onColor(settings.primaryColor))
  root.style.setProperty('--sidebar', sidebarColor(settings.primaryColor))
  root.style.setProperty('--primary-soft', softColor(settings.primaryColor))
}
