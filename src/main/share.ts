import { execFile } from 'node:child_process'
import { shell } from 'electron'

export async function copyFileToClipboard(filePath: string): Promise<void> {
  const command = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '$list = New-Object System.Collections.Specialized.StringCollection',
    '$list.Add($env:VINOTECA_PDF)',
    '[System.Windows.Forms.Clipboard]::SetFileDropList($list)'
  ].join('; ')
  await new Promise<void>((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-STA', '-Command', command],
      { env: { ...process.env, VINOTECA_PDF: filePath }, windowsHide: true, timeout: 15000 },
      (error) => {
        if (error) reject(new Error('No se pudo preparar el PDF para pegarlo en WhatsApp.'))
        else resolve()
      }
    )
  })
}

export async function openWhatsapp(text: string): Promise<'app' | 'web'> {
  const encoded = encodeURIComponent(text)
  try {
    await shell.openExternal(`whatsapp://send?text=${encoded}`)
    return 'app'
  } catch {
    try {
      await shell.openExternal('https://web.whatsapp.com/')
      return 'web'
    } catch {
      throw new Error('No se pudo abrir WhatsApp.')
    }
  }
}
