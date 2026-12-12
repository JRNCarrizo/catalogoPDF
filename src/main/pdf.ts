import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import type { PdfOptions, Product, Settings } from '@shared/types'
import { formatMoney, groupProducts, productMeta, selectProducts } from '@shared/format'
import { onColor } from '@shared/color'

const require = createRequire(__filename)

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 40
const FOOTER_GAP = 48

function fontFile(name: string): string {
  const packageJson = require.resolve('dejavu-fonts-ttf/package.json')
  const candidate = path.join(path.dirname(packageJson), 'ttf', name)
  const unpacked = candidate.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`)
  if (fs.existsSync(unpacked)) return unpacked
  if (fs.existsSync(candidate)) return candidate
  throw new Error(`No se encontró la fuente ${name}`)
}

function contentWidth(): number {
  return PAGE_W - MARGIN * 2
}

function safeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function renderCatalog(input: {
  products: Product[]
  settings: Settings
  logoPath?: string | null
  options: PdfOptions
}): Promise<Buffer> {
  const products = selectProducts(input.products, input.options)
  const settings = input.settings
  const primary = settings.primaryColor
  const accent = settings.accentColor
  const inkOnPrimary = onColor(primary)
  const subOnPrimary = inkOnPrimary === '#FFFFFF' ? '#F4E8DF' : '#4A3B36'

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      bufferPages: true,
      info: {
        Title: `${settings.businessName} - ${settings.catalogTitle || 'Lista de precios'}`,
        Author: settings.businessName
      }
    })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    try {
      doc.registerFont('serif', fontFile('DejaVuSerif.ttf'))
      doc.registerFont('serif-bold', fontFile('DejaVuSerif-Bold.ttf'))
      doc.registerFont('sans', fontFile('DejaVuSans.ttf'))
      doc.registerFont('sans-bold', fontFile('DejaVuSans-Bold.ttf'))
      doc.registerFont('sans-italic', fontFile('DejaVuSans-Oblique.ttf'))

      let y = 0

      const measure = (font: string, size: number, text: string, width: number) => {
        doc.font(font).fontSize(size)
        return doc.heightOfString(text, { width })
      }

      const drawMiniHeader = () => {
        doc.rect(0, 0, PAGE_W, 34).fill(primary)
        doc.fillColor(inkOnPrimary).font('sans-bold').fontSize(10)
        doc.text(safeText(settings.businessName), MARGIN, 11, {
          width: contentWidth(),
          height: 14,
          lineBreak: false,
          ellipsis: true
        })
      }

      const drawFirstHeader = () => {
        const hasLogo = Boolean(input.logoPath && fs.existsSync(input.logoPath))
        const textWidth = contentWidth() - (hasLogo ? 84 : 0)
        const name = safeText(settings.businessName) || 'Vinoteca'
        const titleSize = name.length > 34 ? 18 : name.length > 24 ? 21 : 26
        const tagline = safeText(settings.tagline)
        const contact = [
          settings.city,
          settings.phone ? `Tel. ${settings.phone}` : '',
          settings.whatsapp ? `WhatsApp ${settings.whatsapp}` : '',
          settings.email
        ]
          .map((part) => safeText(part))
          .filter(Boolean)
          .join('   ·   ')

        const nameHeight = measure('serif-bold', titleSize, name, textWidth)
        const taglineHeight = tagline ? measure('sans', 11, tagline, textWidth) : 0
        const contactHeight = contact ? measure('sans', 9, contact, textWidth) : 0
        let cursor = 28 + nameHeight
        if (tagline) cursor += 6 + taglineHeight
        if (contact) cursor += 6 + contactHeight
        const headerHeight = Math.max(cursor + 18, hasLogo ? 112 : 96)

        doc.rect(0, 0, PAGE_W, headerHeight).fill(primary)
        doc.rect(0, headerHeight, PAGE_W, 5).fill(accent)

        if (hasLogo && input.logoPath) {
          try {
            doc.image(input.logoPath, PAGE_W - MARGIN - 64, 24, { fit: [64, 64] })
          } catch {
            // Un logo dañado no debería impedir el catálogo.
          }
        }

        let textY = 28
        doc.fillColor(inkOnPrimary).font('serif-bold').fontSize(titleSize)
        doc.text(name, MARGIN, textY, { width: textWidth })
        textY += nameHeight
        if (tagline) {
          textY += 6
          doc.fillColor(subOnPrimary).font('sans').fontSize(11)
          doc.text(tagline, MARGIN, textY, { width: textWidth })
          textY += taglineHeight
        }
        if (contact) {
          textY += 6
          doc.fillColor(subOnPrimary).font('sans').fontSize(9)
          doc.text(contact, MARGIN, textY, { width: textWidth })
        }

        y = headerHeight + 22
        const dateLabel = new Date().toLocaleDateString('es-AR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })
        doc.fillColor(primary).font('serif-bold').fontSize(15)
        doc.text(safeText(settings.catalogTitle) || 'Lista de precios', MARGIN, y, {
          width: 330,
          height: 20,
          lineBreak: false,
          ellipsis: true
        })
        doc.fillColor('#7C6E68').font('sans').fontSize(10)
        doc.text(dateLabel, PAGE_W - MARGIN - 190, y + 3, {
          width: 190,
          align: 'right',
          height: 14,
          lineBreak: false
        })
        y += 26
        doc
          .moveTo(MARGIN, y)
          .lineTo(PAGE_W - MARGIN, y)
          .lineWidth(1.2)
          .strokeColor(accent)
          .stroke()
        y += 16
      }

      const newPage = () => {
        doc.addPage({ size: 'A4', margin: 0 })
        drawMiniHeader()
        y = 52
      }

      const ensure = (height: number) => {
        if (y + height > PAGE_H - FOOTER_GAP) newPage()
      }

      drawFirstHeader()

      if (products.length === 0) {
        doc.fillColor('#7C6E68').font('sans').fontSize(12)
        doc.text('No hay vinos para mostrar con los filtros elegidos.', MARGIN, y, { width: contentWidth() })
      } else {
        const priceWidth = 120
        const textWidth = contentWidth() - priceWidth - 12
        const groups = groupProducts(products, input.options.groupByType)

        groups.forEach((group, groupIndex) => {
          if (group.label) {
            const block = input.options.includeDescription ? 78 : 58
            ensure(block)
            if (groupIndex > 0) y += 8
            doc.fillColor(primary).font('sans-bold').fontSize(11)
            doc.text(group.label.toUpperCase(), MARGIN, y, { width: contentWidth() })
            y += 16
            doc
              .moveTo(MARGIN, y)
              .lineTo(MARGIN + 72, y)
              .lineWidth(1.4)
              .strokeColor(accent)
              .stroke()
            y += 12
          }

          group.items.forEach((product) => {
            const name = safeText(product.name)
            const meta = productMeta(product)
            const description =
              input.options.includeDescription && product.description ? safeText(product.description) : ''
            const nameHeight = measure('sans-bold', 12, name, textWidth)
            const metaHeight = meta ? measure('sans', 9, meta, textWidth) : 0
            const descriptionHeight = description ? measure('sans-italic', 9, description, textWidth) : 0
            const rowHeight =
              nameHeight + (meta ? 3 + metaHeight : 0) + (description ? 4 + descriptionHeight : 0) + 14

            ensure(rowHeight)
            const top = y
            const price = formatMoney(product.price, settings.currency)
            doc.fillColor(primary).font('serif-bold').fontSize(13)
            doc.text(price, MARGIN + textWidth + 12, top, {
              width: priceWidth,
              align: 'right',
              height: 18,
              lineBreak: false
            })
            doc.fillColor('#241816').font('sans-bold').fontSize(12)
            doc.text(name, MARGIN, top, { width: textWidth })
            let rowY = top + nameHeight
            if (meta) {
              rowY += 3
              doc.fillColor('#7C6E68').font('sans').fontSize(9)
              doc.text(meta, MARGIN, rowY, { width: textWidth })
              rowY += metaHeight
            }
            if (description) {
              rowY += 4
              doc.fillColor('#4E433E').font('sans-italic').fontSize(9)
              doc.text(description, MARGIN, rowY, { width: textWidth })
            }
            y = top + rowHeight
            doc
              .moveTo(MARGIN, y - 6)
              .lineTo(PAGE_W - MARGIN, y - 6)
              .lineWidth(0.4)
              .strokeColor('#E6DCD3')
              .stroke()
          })
        })

        ensure(22)
        const countLabel = products.length === 1 ? '1 vino en esta lista' : `${products.length} vinos en esta lista`
        doc.fillColor('#8A7B74').font('sans').fontSize(9)
        doc.text(countLabel, MARGIN, y, { width: contentWidth(), lineBreak: false, height: 12 })
      }

      const range = doc.bufferedPageRange()
      for (let index = 0; index < range.count; index += 1) {
        doc.switchToPage(index)
        doc.page.margins.bottom = 0
        doc.save()
        doc
          .moveTo(MARGIN, PAGE_H - 36)
          .lineTo(PAGE_W - MARGIN, PAGE_H - 36)
          .lineWidth(0.6)
          .strokeColor('#E4D9CF')
          .stroke()
        doc.fillColor('#8A7B74').font('sans').fontSize(8)
        doc.text(safeText(settings.businessName), MARGIN, PAGE_H - 26, {
          width: 340,
          height: 12,
          lineBreak: false,
          ellipsis: true
        })
        doc.text(`${index + 1} / ${range.count}`, PAGE_W - MARGIN - 70, PAGE_H - 26, {
          width: 70,
          align: 'right',
          height: 12,
          lineBreak: false
        })
        doc.restore()
      }

      doc.end()
    } catch (error) {
      reject(error)
    }
  })
}
