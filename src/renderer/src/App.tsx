import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppState, ProductInput, Settings, UpdateCheckResult } from '@shared/types'
import { applyBrand } from './brand'
import { Icon } from './components/Icon'
import { Dialog } from './components/Dialog'
import { errorMessage } from './feedback'
import { Catalog } from './views/Catalog'
import { Home } from './views/Home'
import { SettingsView } from './views/Settings'
import { Stock } from './views/Stock'

type View = 'home' | 'stock' | 'catalog' | 'settings'
type Notice = { text: string; tone: 'ok' | 'bad' } | null

const NAV: { id: View; label: string; icon: 'home' | 'stock' | 'catalog' | 'settings' }[] = [
  { id: 'home', label: 'Resumen', icon: 'home' },
  { id: 'stock', label: 'Stock', icon: 'stock' },
  { id: 'catalog', label: 'Catálogo', icon: 'catalog' },
  { id: 'settings', label: 'Ajustes', icon: 'settings' }
]

export function App() {
  const [state, setState] = useState<AppState | null>(null)
  const [view, setView] = useState<View>('home')
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [loadError, setLoadError] = useState('')
  const [confirmSamples, setConfirmSamples] = useState(false)
  const [confirmImport, setConfirmImport] = useState(false)
  const [preview, setPreview] = useState<{ primaryColor: string; accentColor: string } | null>(null)
  const [update, setUpdate] = useState<UpdateCheckResult | null>(null)
  const [phase, setPhase] = useState<'idle' | 'downloading' | 'ready'>('idle')
  const [progress, setProgress] = useState(0)
  const checked = useRef(false)

  const notify = useCallback((text: string, tone: 'ok' | 'bad' = 'ok') => {
    setNotice({ text, tone })
    window.setTimeout(() => {
      setNotice((current) => (current?.text === text ? null : current))
    }, 3600)
  }, [])

  const report = useCallback((error: unknown) => notify(errorMessage(error), 'bad'), [notify])

  useEffect(() => {
    void window.vinoteca
      .getState()
      .then(setState)
      .catch((error: unknown) => setLoadError(errorMessage(error)))
  }, [])

  useEffect(() => {
    window.vinoteca.onUpdateProgress(setProgress)
  }, [])

  useEffect(() => {
    if (!state) return
    applyBrand(preview ?? state.settings)
    void window.vinoteca.setTitle(state.settings.businessName)
  }, [state, preview])

  useEffect(() => {
    if (!state || checked.current) return
    checked.current = true
    void window.vinoteca.checkUpdate().then((result) => {
      if (result.available) setUpdate(result)
    })
  }, [state])

  const finishCreating = useCallback(() => setCreating(false), [])
  const previewColors = useCallback((colors: { primaryColor: string; accentColor: string } | null) => {
    setPreview(colors)
  }, [])

  async function saveProduct(input: ProductInput) {
    const next = await window.vinoteca.saveProduct(input)
    setState(next)
  }

  async function deleteProduct(id: string) {
    try {
      setState(await window.vinoteca.deleteProduct(id))
      notify('Vino eliminado.')
    } catch (error) {
      report(error)
    }
  }

  async function clearSamples() {
    try {
      setState(await window.vinoteca.clearSamples())
      setConfirmSamples(false)
      notify('Se borraron los vinos de ejemplo.')
    } catch (error) {
      report(error)
    }
  }

  async function saveSettings(input: Settings) {
    try {
      const next = await window.vinoteca.saveSettings(input)
      setState(next)
      notify('Cambios guardados.')
    } catch (error) {
      report(error)
      throw error
    }
  }

  async function pickLogo() {
    try {
      setState(await window.vinoteca.pickLogo())
    } catch (error) {
      report(error)
    }
  }

  async function clearLogo() {
    try {
      setState(await window.vinoteca.clearLogo())
      notify('Logo quitado.')
    } catch (error) {
      report(error)
    }
  }

  async function exportBackup() {
    try {
      const result = await window.vinoteca.exportBackup()
      if (result.saved) notify('Respaldo guardado.')
    } catch (error) {
      report(error)
    }
  }

  async function importBackup() {
    setConfirmImport(false)
    try {
      setState(await window.vinoteca.importBackup())
      notify('Respaldo importado.')
    } catch (error) {
      report(error)
    }
  }

  function onChecked(result: UpdateCheckResult) {
    setUpdate(result.available ? result : null)
    if (!result.available) setPhase('idle')
  }

  async function download() {
    setPhase('downloading')
    setProgress(0)
    try {
      await window.vinoteca.downloadUpdate()
      setPhase('ready')
    } catch (error) {
      setPhase('idle')
      report(error)
    }
  }

  async function install() {
    try {
      await window.vinoteca.installUpdate()
    } catch (error) {
      report(error)
    }
  }

  if (loadError) {
    return (
      <div className="boot">
        <h1>No se pudo abrir Vinoteca</h1>
        <p>{loadError}</p>
      </div>
    )
  }

  if (!state) {
    return (
      <div className="boot">
        <p>Abriendo la vinoteca…</p>
      </div>
    )
  }

  const samples = state.products.some((product) => product.sample)

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          {state.logoDataUrl ? <img src={state.logoDataUrl} alt="" /> : <span className="brand-mark">V</span>}
          <div>
            <strong>{state.settings.businessName}</strong>
            <small>Vinoteca</small>
          </div>
        </div>
        <nav>
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={view === item.id ? 'nav-btn active' : 'nav-btn'}
              onClick={() => setView(item.id)}
            >
              <Icon name={item.icon} />
              {item.label}
            </button>
          ))}
        </nav>
        <footer>
          <span>{state.products.length} vinos</span>
          <span>Versión {state.version}</span>
        </footer>
      </aside>

      <main>
        {update?.available && (
          <div className="update-banner">
            <div>
              <strong>Versión {update.latest} disponible</strong>
              <p>{update.notes || 'Hay una actualización lista para esta PC.'}</p>
            </div>
            {phase === 'downloading' ? (
              <div className="progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${progress}%` }} />
                <em>{progress}%</em>
              </div>
            ) : phase === 'ready' ? (
              <button type="button" className="btn btn-primary" onClick={() => void install()}>
                Instalar y reiniciar
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void download()}>
                Descargar
              </button>
            )}
          </div>
        )}

        {view === 'home' && (
          <Home
            products={state.products}
            settings={state.settings}
            onNavigate={setView}
            onAdd={() => {
              setCreating(true)
              setView('stock')
            }}
            onClearSamples={() => samples && setConfirmSamples(true)}
          />
        )}
        {view === 'stock' && (
          <Stock
            products={state.products}
            currency={state.settings.currency}
            creating={creating}
            onCreatingHandled={finishCreating}
            onSave={saveProduct}
            onDelete={deleteProduct}
            onError={(message) => notify(message, 'bad')}
          />
        )}
        {view === 'catalog' && (
          <Catalog
            products={state.products}
            onClearSamples={() => samples && setConfirmSamples(true)}
            onSaved={() => notify('Catálogo guardado. Se abrió la carpeta para que lo puedas enviar.')}
            onError={report}
          />
        )}
        {view === 'settings' && (
          <SettingsView
            settings={state.settings}
            logoDataUrl={state.logoDataUrl}
            version={state.version}
            activeUpdateUrl={state.updateUrl}
            onPreview={previewColors}
            onSave={saveSettings}
            onPickLogo={pickLogo}
            onClearLogo={clearLogo}
            onExport={exportBackup}
            onImport={() => setConfirmImport(true)}
            onChecked={onChecked}
          />
        )}
      </main>

      {notice && <div className={notice.tone === 'bad' ? 'toast bad' : 'toast'}>{notice.text}</div>}

      {confirmSamples && (
        <Dialog
          title="¿Borrar los vinos de ejemplo?"
          body="Se van Malbec Reserva, Cabernet Franc, Chardonnay y Extra Brut si siguen marcados como ejemplo. Los que hayas editado quedan."
          confirmLabel="Borrar ejemplos"
          danger
          onCancel={() => setConfirmSamples(false)}
          onConfirm={() => void clearSamples()}
        />
      )}

      {confirmImport && (
        <Dialog
          title="¿Importar un respaldo?"
          body="Reemplaza los vinos y la marca de esta PC por los del archivo que elijas."
          confirmLabel="Elegir archivo"
          onCancel={() => setConfirmImport(false)}
          onConfirm={() => void importBackup()}
        />
      )}
    </div>
  )
}
