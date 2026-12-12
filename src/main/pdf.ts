import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import type { PdfOptions, Product, Settings } from '@shared/types'
import { formatMoney, groupProducts, productMeta, selectProducts } from '@shared/format'
import { onColor } from '@shared/color'

const require = createRequire(__filename)

export type CatalogLayout = 'a4' | 'mobile'

function fontFile(name: string): string {
  const packageJson = require.resolve('dejavu-fonts-ttf/package.json')
  const candidate = path.join(path.dirname(packageJson), 'ttf', name)
  const unpacked = candidate.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`)
  if (fs.existsSync(unpacked)) return unpacked
  if (fs.existsSync(candidate)) return candidate
  throw new Error(`No se encontró la fuente ${name}`)
}

function safeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function renderCatalog(input: {
  products: Product[]
  settings: Settings
  logoPath?: string | null
  photoFor?: (product: Product) => string | null
  options: PdfOptions
  layout?: CatalogLayout
}): Promise<Buffer> {
  const products = selectProducts(input.products, input.options)
  const settings = input.settings
  const primary = settings.primaryColor
  const accent = settings.accentColor
  const inkOnPrimary = onColor(primary)
  const subOnPrimary = inkOnPrimary === '#FFFFFF' ? '#F4E8DF' : '#4A3B36'
  const mobile = input.layout === 'mobile'
  const pageWidth = mobile ? 390 : 595.28
  const pageHeight = mobile ? 780 : 841.89
  const margin = mobile ? 20 : 40
  const footerGap = mobile ? 62 : 66
  const pageSize = mobile ? ([pageWidth, pageHeight] as [number, number]) : 'A4'
  const width = () => pageWidth - margin * 2

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: pageSize,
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
        doc.rect(0, 0, pageWidth, mobile ? 40 : 34).fill(primary)
        doc.fillColor(inkOnPrimary).font('sans-bold').fontSize(mobile ? 12 : 10)
        doc.text(safeText(settings.businessName), margin, mobile ? 13 : 11, {
          width: width(),
          height: 14,
          lineBreak: false,
          ellipsis: true
        })
      }

      const drawFirstHeader = () => {
        const hasLogo = Boolean(input.logoPath && fs.existsSync(input.logoPath))
        const logoBox = mobile ? 52 : 64
        const textWidth = width() - (hasLogo ? logoBox + 16 : 0)
        const name = safeText(settings.businessName) || 'Vinoteca'
        const titleSize = mobile ? (name.length > 22 ? 18 : 22) : name.length > 34 ? 18 : name.length > 24 ? 21 : 26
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
        const headerHeight = Math.max(cursor + (mobile ? 16 : 18), hasLogo ? (mobile ? 92 : 112) : mobile ? 88 : 96)

        doc.rect(0, 0, pageWidth, headerHeight).fill(primary)
        doc.rect(0, headerHeight, pageWidth, mobile ? 4 : 5).fill(accent)

        if (hasLogo && input.logoPath) {
          try {
            doc.image(input.logoPath, pageWidth - margin - logoBox, mobile ? 18 : 24, { fit: [logoBox, logoBox] })
          } catch {
            // Un logo dañado no debería impedir el catálogo.
          }
        }

        let textY = 28
        doc.fillColor(inkOnPrimary).font('serif-bold').fontSize(titleSize)
        doc.text(name, margin, textY, { width: textWidth })
        textY += nameHeight
        if (tagline) {
          textY += 6
          doc.fillColor(subOnPrimary).font('sans').fontSize(11)
          doc.text(tagline, margin, textY, { width: textWidth })
          textY += taglineHeight
        }
        if (contact) {
          textY += 6
          doc.fillColor(subOnPrimary).font('sans').fontSize(9)
          doc.text(contact, margin, textY, { width: textWidth })
        }

        y = headerHeight + (mobile ? 18 : 22)
        const dateLabel = new Date().toLocaleDateString('es-AR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })
        doc.fillColor(primary).font('serif-bold').fontSize(mobile ? 16 : 15)
        doc.text(safeText(settings.catalogTitle) || 'Lista de precios', margin, y, {
          width: mobile ? width() : 330,
          height: 20,
          lineBreak: false,
          ellipsis: true
        })
        if (mobile) {
          y += 22
          doc.fillColor('#7C6E68').font('sans').fontSize(11)
          doc.text(dateLabel, margin, y, { width: width(), height: 16, lineBreak: false })
          y += 18
        } else {
          doc.fillColor('#7C6E68').font('sans').fontSize(10)
          doc.text(dateLabel, pageWidth - margin - 190, y + 3, {
            width: 190,
            align: 'right',
            height: 14,
            lineBreak: false
          })
          y += 26
        }
        doc
          .moveTo(margin, y)
          .lineTo(pageWidth - margin, y)
          .lineWidth(1.2)
          .strokeColor(accent)
          .stroke()
        y += 16
      }

      const newPage = () => {
        doc.addPage({ size: pageSize, margin: 0 })
        drawMiniHeader()
        y = mobile ? 58 : 52
      }

      const ensure = (height: number) => {
        if (y + height > pageHeight - footerGap) newPage()
      }

      drawFirstHeader()

      if (products.length === 0) {
        doc.fillColor('#7C6E68').font('sans').fontSize(12)
        doc.text('No hay vinos para mostrar con los filtros elegidos.', margin, y, { width: width() })
      } else {
        const priceWidth = mobile ? 118 : 120
        const photoBox = mobile ? 68 : 52
        const groups = groupProducts(products, input.options.groupByType)

        groups.forEach((group, groupIndex) => {
          if (group.label) {
            const block = input.options.includeDescription ? 78 : 58
            ensure(block)
            if (groupIndex > 0) y += 8
            doc.fillColor(primary).font('sans-bold').fontSize(11)
            doc.text(group.label.toUpperCase(), margin, y, { width: width() })
            y += 16
            doc
              .moveTo(margin, y)
              .lineTo(margin + 72, y)
              .lineWidth(1.4)
              .strokeColor(accent)
              .stroke()
            y += 12
          }

          group.items.forEach((product) => {
            const photoPath = input.photoFor?.(product) ?? null
            const hasPhoto = input.options.includeImages !== false && Boolean(photoPath && fs.existsSync(photoPath))
            const indent = hasPhoto ? photoBox + 10 : 0
            const textWidth = width() - priceWidth - 12 - indent
            const name = safeText(product.name)
            const meta = productMeta(product)
            const description =
              input.options.includeDescription && product.description ? safeText(product.description) : ''
            const nameSize = mobile ? 14 : 12
            const metaSize = mobile ? 11 : 9
            const nameHeight = measure('sans-bold', nameSize, name, textWidth)
            const metaHeight = meta ? measure('sans', metaSize, meta, textWidth) : 0
            const descriptionHeight = description ? measure('sans-italic', metaSize, description, textWidth) : 0
            const textHeight = nameHeight + (meta ? 3 + metaHeight : 0) + (description ? 4 + descriptionHeight : 0)
            const rowHeight = Math.max(textHeight, hasPhoto ? photoBox : 0) + (mobile ? 16 : 14)

            ensure(rowHeight)
            const top = y
            const price = formatMoney(product.price, settings.currency)
            if (hasPhoto && photoPath) {
              try {
                doc.image(photoPath, margin, top, { fit: [photoBox, photoBox] })
              } catch {
                // Una foto dañada no debería impedir el catálogo.
              }
            }
            doc.fillColor(primary).font('serif-bold').fontSize(mobile ? 16 : 13)
            doc.text(price, margin + indent + textWidth + 12, top, {
              width: priceWidth,
              align: 'right',
              height: 18,
              lineBreak: false
            })
            doc.fillColor('#241816').font('sans-bold').fontSize(nameSize)
            doc.text(name, margin + indent, top, { width: textWidth })
            let rowY = top + nameHeight
            if (meta) {
              rowY += 3
              doc.fillColor('#7C6E68').font('sans').fontSize(metaSize)
              doc.text(meta, margin + indent, rowY, { width: textWidth })
              rowY += metaHeight
            }
            if (description) {
              rowY += 4
              doc.fillColor('#4E433E').font('sans-italic').fontSize(metaSize)
              doc.text(description, margin + indent, rowY, { width: textWidth })
            }
            y = top + rowHeight
            doc
              .moveTo(margin, y - 6)
              .lineTo(pageWidth - margin, y - 6)
              .lineWidth(0.4)
              .strokeColor('#E6DCD3')
              .stroke()
          })
        })

        ensure(22)
        const countLabel = products.length === 1 ? '1 vino en esta lista' : `${products.length} vinos en esta lista`
        doc.fillColor('#8A7B74').font('sans').fontSize(9)
        doc.text(countLabel, margin, y, { width: width(), lineBreak: false, height: 12 })
      }

      const range = doc.bufferedPageRange()
      for (let index = 0; index < range.count; index += 1) {
        doc.switchToPage(index)
        doc.page.margins.bottom = 0
        doc.save()
        doc
          .moveTo(margin, pageHeight - 50)
          .lineTo(pageWidth - margin, pageHeight - 50)
          .lineWidth(0.6)
          .strokeColor('#E4D9CF')
          .stroke()
        doc.fillColor('#8A7B74').font('sans').fontSize(8)
        doc.text(safeText(settings.businessName), margin, pageHeight - 40, {
          width: width() - 78,
          height: 12,
          lineBreak: false,
          ellipsis: true
        })
        doc.text(`${index + 1} / ${range.count}`, pageWidth - margin - 70, pageHeight - 40, {
          width: 70,
          align: 'right',
          height: 12,
          lineBreak: false
        })
        const creditY = pageHeight - 26
        const creditPrefix = 'Desarrollado por '
        const creditName = 'Jrncarrizo'
        const prefixWidth = doc.widthOfString(creditPrefix)
        const nameWidth = doc.widthOfString(creditName)
        doc.text(creditPrefix, margin, creditY, { lineBreak: false, height: 12 })
        doc.fillColor('#5C463F').text(creditName, margin + prefixWidth, creditY, {
          lineBreak: false,
          height: 12
        })
        doc
          .moveTo(margin + prefixWidth, creditY + 9)
          .lineTo(margin + prefixWidth + nameWidth, creditY + 9)
          .lineWidth(0.4)
          .strokeColor('#5C463F')
          .stroke()
        doc.link(margin + prefixWidth, creditY, nameWidth, 10, 'mailto:jrncarrizo@gmail.com')
        doc.fillColor('#8A7B74').text('  ·  © 2026', margin + prefixWidth + nameWidth, creditY, {
          lineBreak: false,
          height: 12
        })
        doc.restore()
      }

      doc.end()
    } catch (error) {
      reject(error)
    }
  })
}
