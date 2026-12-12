import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Settings, UpdateCheckResult } from '@shared/types'
import { COLOR_PRESETS } from '@shared/types'
import { onColor } from '@shared/color'
import { isHttpUrl } from '@shared/format'

interface SettingsViewProps {
  settings: Settings
  logoDataUrl: string | null
  version: string
  activeUpdateUrl: string
  onPreview: (colors: { primaryColor: string; accentColor: string } | null) => void
  onSave: (settings: Settings) => Promise<void>
  onPickLogo: () => Promise<void>
  onClearLogo: () => Promise<void>
  onExport: () => Promise<void>
  onImport: () => void
  onChecked: (result: UpdateCheckResult) => void
}

export function SettingsView({
  settings,
  logoDataUrl,
  version,
  activeUpdateUrl,
  onPreview,
  onSave,
  onPickLogo,
  onClearLogo,
  onExport,
  onImport,
  onChecked
}: SettingsViewProps) {
  const [draft, setDraft] = useState(settings)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkText, setCheckText] = useState('')
  const previousSettings = useRef(settings)

  useEffect(() => {
    const before = previousSettings.current
    previousSettings.current = settings
    const { logoFile: previousLogo, ...previousRest } = before
    const { logoFile: nextLogo, ...nextRest } = settings
    void previousLogo
    void nextLogo
    const onlyLogoChanged = JSON.stringify(previousRest) === JSON.stringify(nextRest)
    setDraft((current) => (onlyLogoChanged ? { ...current, logoFile: settings.logoFile } : settings))
  }, [settings])

  useEffect(() => {
    onPreview({ primaryColor: draft.primaryColor, accentColor: draft.accentColor })
  }, [draft.primaryColor, draft.accentColor, onPreview])

  useEffect(() => {
    return () => onPreview(null)
  }, [onPreview])

  const contact = [draft.city, draft.phone, draft.whatsapp, draft.email].filter(Boolean).join('  ·  ')
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (draft.updateManifestUrl.trim() && !isHttpUrl(draft.updateManifestUrl)) {
      setCheckText('La dirección de actualizaciones tiene que empezar con http:// o https://')
      return
    }
    setBusy(true)
    try {
      await onSave(draft)
    } finally {
      setBusy(false)
    }
  }

  async function check() {
    setChecking(true)
    setCheckText('')
    try {
      if (dirty) await onSave(draft)
      const result = await window.vinoteca.checkUpdate()
      onChecked(result)
      if (result.error && !result.available) setCheckText(result.error)
      else if (result.available) setCheckText(`Hay una versión nueva: ${result.latest}.`)
      else setCheckText(`Estás en la última versión (${result.current}).`)
    } catch (error) {
      setCheckText(error instanceof Error ? error.message : 'No se pudo buscar la actualización.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <form className="page" autoComplete="off" onSubmit={(event) => void save(event)}>
      <header className="page-head">
        <div>
          <p className="eyebrow">Ajustes</p>
          <h1>La marca</h1>
          <p className="lede">
            El nombre y los colores quedan en esta PC y salen en el PDF. El programa, en Windows, se llama Vinoteca.
          </p>
        </div>
        <button type="submit" className="btn btn-primary" disabled={!dirty || busy}>
          {busy ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </header>

      <section className="panel">
        <h2>Identidad</h2>
        <div
          className="brand-preview"
          style={{ background: draft.primaryColor, color: onColor(draft.primaryColor) }}
        >
          {logoDataUrl && <img src={logoDataUrl} alt="" />}
          <div>
            <strong>{draft.businessName || 'Mi vinoteca'}</strong>
            {draft.tagline && <em>{draft.tagline}</em>}
            {contact && <span>{contact}</span>}
          </div>
          <i style={{ background: draft.accentColor }} />
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Nombre</span>
            <input
              value={draft.businessName}
              onChange={(event) => setDraft({ ...draft, businessName: event.target.value })}
              placeholder="Viña de Ana"
            />
          </label>
          <label className="field">
            <span>Frase</span>
            <input
              value={draft.tagline}
              onChange={(event) => setDraft({ ...draft, tagline: event.target.value })}
              placeholder="Vinos seleccionados"
            />
          </label>
          <label className="field">
            <span>Título del PDF</span>
            <input
              value={draft.catalogTitle}
              onChange={(event) => setDraft({ ...draft, catalogTitle: event.target.value })}
              placeholder="Lista de precios"
            />
          </label>
          <label className="field">
            <span>Moneda</span>
            <select value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value })}>
              <option value="ARS">Pesos (ARS)</option>
              <option value="USD">Dólares (USD)</option>
              <option value="EUR">Euros (EUR)</option>
            </select>
          </label>
        </div>
        <div className="logo-row">
          {logoDataUrl ? <img className="logo-thumb" src={logoDataUrl} alt="Logo actual" /> : <div className="logo-thumb empty">Sin logo</div>}
          <div>
            <div className="row-actions">
              <button type="button" className="btn btn-ghost" onClick={() => void onPickLogo()}>
                Elegir imagen
              </button>
              {logoDataUrl && (
                <button type="button" className="btn btn-text" onClick={() => void onClearLogo()}>
                  Quitar
                </button>
              )}
            </div>
            <p className="hint">PNG o JPG, menos de 2 MB. Se ve en el programa y en el encabezado del PDF.</p>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Colores</h2>
        <div className="presets">
          {COLOR_PRESETS.map((preset) => {
            const active = draft.primaryColor === preset.primary && draft.accentColor === preset.accent
            return (
              <button
                type="button"
                key={preset.id}
                className={active ? 'preset active' : 'preset'}
                onClick={() => setDraft({ ...draft, primaryColor: preset.primary, accentColor: preset.accent })}
              >
                <i style={{ background: preset.primary }} />
                <i style={{ background: preset.accent }} />
                {preset.name}
              </button>
            )
          })}
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Color principal</span>
            <span className="color-line">
              <input
                type="color"
                value={draft.primaryColor}
                onChange={(event) => setDraft({ ...draft, primaryColor: event.target.value.toUpperCase() })}
                aria-label="Elegir color principal"
              />
              <input
                value={draft.primaryColor}
                onChange={(event) => setDraft({ ...draft, primaryColor: event.target.value })}
                spellCheck={false}
              />
            </span>
          </label>
          <label className="field">
            <span>Color de detalle</span>
            <span className="color-line">
              <input
                type="color"
                value={draft.accentColor}
                onChange={(event) => setDraft({ ...draft, accentColor: event.target.value.toUpperCase() })}
                aria-label="Elegir color de detalle"
              />
              <input
                value={draft.accentColor}
                onChange={(event) => setDraft({ ...draft, accentColor: event.target.value })}
                spellCheck={false}
              />
            </span>
          </label>
        </div>
      </section>

      <section className="panel">
        <h2>Contacto que sale en el PDF</h2>
        <div className="form-grid">
          <label className="field">
            <span>Ciudad</span>
            <input
              value={draft.city}
              onChange={(event) => setDraft({ ...draft, city: event.target.value })}
              placeholder="Mendoza"
            />
          </label>
          <label className="field">
            <span>Teléfono</span>
            <input
              value={draft.phone}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              placeholder="261 000 0000"
            />
          </label>
          <label className="field">
            <span>WhatsApp</span>
            <input
              value={draft.whatsapp}
              onChange={(event) => setDraft({ ...draft, whatsapp: event.target.value })}
              placeholder="11 5555 5555"
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={draft.email}
              onChange={(event) => setDraft({ ...draft, email: event.target.value })}
              placeholder="hola@vinoteca.com"
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <h2>Actualizaciones</h2>
        <p className="muted">Versión instalada: {version}</p>
        <label className="field">
          <span>Dirección del archivo de actualizaciones</span>
          <input
            value={draft.updateManifestUrl}
            onChange={(event) => setDraft({ ...draft, updateManifestUrl: event.target.value })}
            placeholder="https://api.github.com/repos/JRNCarrizo/catalogoPDF/releases/latest"
            spellCheck={false}
          />
        </label>
        <p className="hint">
          {activeUpdateUrl
            ? `Ahora se busca en ${activeUpdateUrl}`
            : 'Sin una dirección, esta PC no puede buscar versiones nuevas.'}
        </p>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" disabled={checking} onClick={() => void check()}>
            {checking ? 'Buscando…' : 'Buscar actualización'}
          </button>
        </div>
        {checkText && <p className="hint">{checkText}</p>}
        <details className="help">
          <summary>Cómo publicar una actualización para los demás</summary>
          <ol>
            <li>Subí el número de versión en package.json, por ejemplo de 1.0.0 a 1.0.1.</li>
            <li>En la carpeta del proyecto corré npm run dist. Eso arma release\Vinoteca-Setup-1.0.1.exe.</li>
            <li>
              En GitHub, en JRNCarrizo/catalogoPDF, creá un release. El tag tiene que ser la versión, por ejemplo
              v1.0.1.
            </li>
            <li>Adjuntá el .exe a ese release y publicalo. El programa lo descarga de ahí.</li>
          </ol>
          <p>
            Windows puede mostrar un aviso la primera vez, porque el instalador no lleva una firma de pago. En ese
            cartel: Más información, y después Ejecutar de todas formas.
          </p>
        </details>
      </section>

      <section className="panel">
        <h2>Respaldo</h2>
        <p className="muted">
          El respaldo guarda los vinos, la marca y el logo. Sirve si cambiás de computadora. Una actualización no borra
          el stock.
        </p>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void onExport()}>
            Exportar respaldo
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void onImport()}>
            Importar respaldo
          </button>
        </div>
      </section>
    </form>
  )
}
