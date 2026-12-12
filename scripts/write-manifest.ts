import fs from 'node:fs'
import path from 'node:path'
import packageJson from '../package.json'
import { parseManifest } from '../shared/format'

const url = process.argv[2]
const notes = process.argv.slice(3).join(' ').trim() || 'Nueva versión de Vinoteca.'

if (!url) {
  console.error('Uso: npm run manifest -- "https://enlace-directo/Vinoteca-Setup-1.0.1.exe" "Qué cambió"')
  process.exit(1)
}

const manifest = parseManifest({ version: packageJson.version, url, notes })
const directory = path.join(process.cwd(), 'release')
fs.mkdirSync(directory, { recursive: true })
const file = path.join(directory, 'version.json')
fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
console.log(`Listo: ${file}`)
console.log('Subí version.json siempre a la misma dirección, y el .exe al enlace que quedó adentro.')
console.log('Esa dirección fija de version.json es la que va en update.config.json.')
