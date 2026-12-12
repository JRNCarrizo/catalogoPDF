import { useEffect, useMemo, useRef, useState } from 'react'
import type { PdfOptions, Product } from '@shared/types'
import { DEFAULT_PDF_OPTIONS } from '@shared/types'
import { selectProducts } from '@shared/format'

const OPTIONS_KEY = 'vinoteca-pdf-options'

interface CatalogProps {
  products: Product[]
  onClearSamples: () => void
  onSaved: (filePath: string) => void
  onError: (message: string) => void
}

function loadOptions(): PdfOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY)
    if (!raw) return DEFAULT_PDF_OPTIONS
    const parsed = JSON.parse(raw) as Partial<PdfOptions>
    return {
      onlyPublished: parsed.onlyPublished !== false,
      onlyInStock: parsed.onlyInStock !== false,
      includeDescription: parsed.includeDescription !== false,
      groupByType: parsed.groupByType !== false
    }
  } catch {
    return DEFAULT_PDF_OPTIONS
  }
}

export function Catalog({ products, onClearSamples, onSaved, onError }: CatalogProps) {
  const [options, setOptions] = useState<PdfOptions>(loadOptions)
  const [previewUrl, setPreviewUrl] = useState('')
  const [pdfBase64, setPdfBase64] = useState('')
  const [rendering, setRendering] = useState(false)
  const [saving, setSaving] = useState(false)
  const samples = products.some((product) => product.sample)
  const included = useMemo(() => selectProducts(products, options).length, [products, options])
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  useEffect(() => {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options))
  }, [options])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      setRendering(true)
      void window.vinoteca
        .renderPdf(options)
        .then((base64) => {
          if (cancelled) return
          const binary = atob(base64)
          const bytes = new Uint8Array(binary.length)
          for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
          const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
          setPreviewUrl((current) => {
            if (current) URL.revokeObjectURL(current)
            return url
          })
          setPdfBase64(base64)
        })
        .catch((error: unknown) => {
          if (cancelled) return
          onErrorRef.current(error instanceof Error ? error.message : 'No se pudo armar la vista previa.')
        })
        .finally(() => {
          if (!cancelled) setRendering(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [options, products])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  async function save() {
    if (!pdfBase64) return
    setSaving(true)
    try {
      const result = await window.vinoteca.savePdf(pdfBase64)
      if (result.saved) onSaved(result.filePath)
    } catch (error) {
      onError(error instanceof Error ? error.message : 'No se pudo guardar el PDF.')
    } finally {
      setSaving(false)
    }
  }

  function toggle(key: keyof PdfOptions) {
    setOptions((current) => ({ ...current, [key]: !current[key] }))
  }

  return (
    <div className="page catalog-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Catálogo</p>
          <h1>Lista para compartir</h1>
          <p className="lede">
            El PDF lleva el nombre, los colores y el contacto de Ajustes. Después lo podés mandar por WhatsApp.
          </p>
        </div>
        <button type="button" className="btn btn-primary" disabled={!pdfBase64 || saving || rendering} onClick={() => void save()}>
          {saving ? 'Guardando…' : 'Guardar PDF'}
        </button>
      </header>

      {samples && (
        <div className="note">
          <p>Los vinos de ejemplo siguen en el stock. Si no los borrás, pueden salir en esta lista.</p>
          <button type="button" className="btn btn-ghost" onClick={onClearSamples}>
            Borrar ejemplos
          </button>
        </div>
      )}

      <div className="catalog-layout">
        <section className="panel options">
          <h2>Qué incluir</h2>
          <p className="muted">
            {included === 0
              ? 'Con estos filtros no entra ningún vino.'
              : included === 1
                ? 'Entra 1 vino.'
                : `Entran ${included} vinos.`}
          </p>
          <label className="check">
            <input type="checkbox" checked={options.onlyPublished} onChange={() => toggle('onlyPublished')} />
            <span>Solo los marcados para el catálogo</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={options.onlyInStock} onChange={() => toggle('onlyInStock')} />
            <span>Ocultar los que no tienen stock</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={options.includeDescription} onChange={() => toggle('includeDescription')} />
            <span>Incluir la descripción</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={options.groupByType} onChange={() => toggle('groupByType')} />
            <span>Agrupar por tipo</span>
          </label>
          <p className="hint">Al guardar se abre la carpeta, así lo encontrás para enviarlo.</p>
        </section>

        <section className="preview-frame">
          {rendering && <p className="preview-status">Armando la vista previa…</p>}
          {previewUrl ? (
            <iframe title="Vista previa del catálogo" src={`${previewUrl}#navpanes=0&toolbar=0&view=FitH`} />
          ) : (
            <p className="preview-status">La vista previa aparece acá.</p>
          )}
        </section>
      </div>
    </div>
  )
}
