import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react'
import type { Product, ProductInput, WineType } from '@shared/types'
import { WINE_TYPES } from '@shared/types'
import { formatMoney, wineLabel } from '@shared/format'
import { Dialog } from '../components/Dialog'
import { errorMessage } from '../feedback'

interface StockProps {
  products: Product[]
  images: Record<string, string>
  currency: string
  creating: boolean
  onCreatingHandled: () => void
  onSave: (input: ProductInput) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onError: (message: string) => void
}

interface Draft {
  id: string
  name: string
  winery: string
  varietal: string
  type: WineType
  vintage: string
  volumeMl: string
  price: string
  stock: string
  description: string
  published: boolean
  sample: boolean
  imageMode: 'keep' | 'replace' | 'clear'
  imagePngBase64: string
  imagePreview: string
}

const EMPTY: Draft = {
  id: '',
  name: '',
  winery: '',
  varietal: '',
  type: 'tinto',
  vintage: '',
  volumeMl: '750',
  price: '',
  stock: '0',
  description: '',
  published: true,
  sample: false,
  imageMode: 'keep',
  imagePngBase64: '',
  imagePreview: ''
}

function toDraft(product: Product, images: Record<string, string>): Draft {
  return {
    id: product.id,
    name: product.name,
    winery: product.winery,
    varietal: product.varietal,
    type: product.type,
    vintage: product.vintage,
    volumeMl: String(product.volumeMl),
    price: Number.isInteger(product.price) ? String(product.price) : String(product.price).replace('.', ','),
    stock: String(product.stock),
    description: product.description,
    published: product.published,
    sample: product.sample,
    imageMode: 'keep',
    imagePngBase64: '',
    imagePreview: images[product.id] ?? ''
  }
}

function parseLooseNumber(value: string): number {
  const raw = value.trim().replace(/\s/g, '')
  if (!raw) return Number.NaN
  if (raw.includes(',')) return Number(raw.replace(/\./g, '').replace(',', '.'))
  if (/^\d{1,3}(\.\d{3})+$/.test(raw)) return Number(raw.replace(/\./g, ''))
  return Number(raw)
}

function focusInput(ref: RefObject<HTMLInputElement | null>) {
  requestAnimationFrame(() => {
    ref.current?.focus()
    ref.current?.select()
  })
}

function onFormEnter(event: ReactKeyboardEvent<HTMLFormElement>, onLast: () => void) {
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
  const current = event.target
  if (!(current instanceof HTMLElement) || current.closest('button')) return
  const fields = [...event.currentTarget.querySelectorAll<HTMLElement>('input, select, textarea')].filter(
    (field) => !field.hasAttribute('disabled')
  )
  const index = fields.indexOf(current)
  if (index < 0) return
  event.preventDefault()
  const next = fields[index + 1]
  if (!next) {
    onLast()
    return
  }
  next.focus()
  if (next instanceof HTMLInputElement && next.type !== 'checkbox') next.select()
}

export function Stock({ products, images, currency, creating, onCreatingHandled, onSave, onDelete, onError }: StockProps) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState<WineType | 'todos'>('todos')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formError, setFormError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null)
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const volumeRef = useRef<HTMLInputElement>(null)
  const priceRef = useRef<HTMLInputElement>(null)
  const stockRef = useRef<HTMLInputElement>(null)
  const draftRef = useRef<Draft | null>(null)
  const saving = useRef(false)
  draftRef.current = draft
  const drawerOpen = draft !== null

  useEffect(() => {
    if (!creating) return
    setDraft({ ...EMPTY })
    setFormError('')
    onCreatingHandled()
  }, [creating, onCreatingHandled])

  useLayoutEffect(() => {
    if (draftRef.current) nameRef.current?.focus()
    else searchRef.current?.focus()
  }, [drawerOpen])

  useEffect(() => {
    if (!draft) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pendingDelete) setDraft(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draft, pendingDelete])

  const visible = useMemo(() => {
    const text = query.trim().toLocaleLowerCase('es')
    return products
      .filter((product) => (type === 'todos' ? true : product.type === type))
      .filter((product) => {
        if (!text) return true
        return [product.name, product.winery, product.varietal, product.vintage]
          .join(' ')
          .toLocaleLowerCase('es')
          .includes(text)
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
  }, [products, query, type])

  function openCreate() {
    setDraft({ ...EMPTY })
    setFormError('')
  }

  async function commit(next: Draft) {
    if (saving.current) return
    const price = parseLooseNumber(next.price)
    const stock = Number(next.stock.trim())
    const volumeMl = Number(next.volumeMl.trim().replace(',', '.'))
    if (!next.name.trim()) {
      setFormError('El vino necesita un nombre.')
      focusInput(nameRef)
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      setFormError('Revisá el precio. Podés escribir 8500 o 8.500.')
      focusInput(priceRef)
      return
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setFormError('El stock tiene que ser un número entero, cero o más.')
      focusInput(stockRef)
      return
    }
    if (!Number.isFinite(volumeMl) || volumeMl <= 0) {
      setFormError('Revisá el volumen en mililitros. Una botella común es 750.')
      focusInput(volumeRef)
      return
    }
    saving.current = true
    setBusy(true)
    setFormError('')
    try {
      await onSave({
        id: next.id || undefined,
        name: next.name,
        winery: next.winery,
        varietal: next.varietal,
        type: next.type,
        vintage: next.vintage,
        volumeMl: Math.round(volumeMl),
        price,
        stock,
        description: next.description,
        published: next.published,
        sample: false,
        imagePngBase64: next.imageMode === 'replace' ? next.imagePngBase64 : next.imageMode === 'clear' ? null : undefined
      })
      setDraft(null)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  async function pickPhoto() {
    if (!draft) return
    try {
      const result = await window.vinoteca.prepareImage()
      if (!result) return
      setDraft((current) =>
        current
          ? {
              ...current,
              imageMode: 'replace',
              imagePngBase64: result.pngBase64,
              imagePreview: `data:image/png;base64,${result.pngBase64}`
            }
          : current
      )
    } catch (error) {
      onError(errorMessage(error))
    }
  }

  async function changeStock(product: Product, stock: number) {
    if (!Number.isInteger(stock) || stock < 0 || stock === product.stock) return
    try {
      await onSave({ ...product, stock })
    } catch (error) {
      onError(errorMessage(error))
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Stock</p>
          <h1>Vinos</h1>
          <p className="lede">Lo que cargás acá es lo que puede salir en el PDF, con el precio de cada uno.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          Agregar vino
        </button>
      </header>

      <div className="toolbar">
        <input
          ref={searchRef}
          type="search"
          placeholder="Buscar por nombre, bodega o varietal"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            openCreate()
          }}
          aria-label="Buscar vinos"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value as WineType | 'todos')}
          aria-label="Filtrar por tipo"
        >
          <option value="todos">Todos los tipos</option>
          {WINE_TYPES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.plural}
            </option>
          ))}
        </select>
      </div>

      <div className="table-wrap panel">
        {visible.length === 0 ? (
          <div className="empty tight">
            <h2>{products.length === 0 ? 'No hay vinos cargados' : 'Ningún vino coincide'}</h2>
            <p>
              {products.length === 0
                ? 'Agregá el primero para empezar el stock.'
                : 'Probá con otro nombre o mostrá todos los tipos.'}
            </p>
          </div>
        ) : (
          <table className="stock-table">
            <thead>
              <tr>
                <th>Vino</th>
                <th>Tipo</th>
                <th>Cosecha</th>
                <th>Stock</th>
                <th>Precio</th>
                <th>Catálogo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((product) => (
                <tr key={product.id} className={product.stock === 0 ? 'dim' : ''}>
                  <td>
                    <div className="wine-cell">
                    {images[product.id] && <img className="wine-thumb" src={images[product.id]} alt="" />}
                    <button type="button" className="linkish" onClick={() => setDraft(toDraft(product, images))}>
                      <strong>{product.name}</strong>
                      <span>{[product.winery, product.varietal].filter(Boolean).join(' · ') || 'Sin bodega'}</span>
                    </button>
                    </div>
                  </td>
                  <td>{wineLabel(product.type)}</td>
                  <td>{product.vintage || '—'}</td>
                  <td>
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label={`Bajar stock de ${product.name}`}
                        onClick={() => void changeStock(product, product.stock - 1)}
                        disabled={product.stock === 0}
                      >
                        −
                      </button>
                      <input
                        aria-label={`Stock de ${product.name}`}
                        inputMode="numeric"
                        value={stockDrafts[product.id] ?? String(product.stock)}
                        onChange={(event) =>
                          setStockDrafts((current) => ({ ...current, [product.id]: event.target.value }))
                        }
                        onBlur={() => {
                          const raw = stockDrafts[product.id]
                          setStockDrafts((current) => {
                            const next = { ...current }
                            delete next[product.id]
                            return next
                          })
                          if (raw === undefined) return
                          const parsed = Number(raw.trim())
                          if (Number.isInteger(parsed) && parsed >= 0) void changeStock(product, parsed)
                        }}
                      />
                      <button
                        type="button"
                        aria-label={`Subir stock de ${product.name}`}
                        onClick={() => void changeStock(product, product.stock + 1)}
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="price">{formatMoney(product.price, currency)}</td>
                  <td>
                    <button
                      type="button"
                      className={product.published ? 'switch on' : 'switch'}
                      aria-pressed={product.published}
                      aria-label={
                        product.published
                          ? `${product.name} está en el catálogo`
                          : `${product.name} no está en el catálogo`
                      }
                      onClick={() => {
                        void onSave({ ...product, published: !product.published }).catch((error: unknown) =>
                          onError(errorMessage(error))
                        )
                      }}
                    >
                      <i />
                    </button>
                  </td>
                  <td className="actions">
                    <button type="button" className="btn btn-text" onClick={() => setDraft(toDraft(product, images))}>
                      Editar
                    </button>
                    <button type="button" className="btn btn-text danger" onClick={() => setPendingDelete(product)}>
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {draft && (
        <div className="backdrop" onMouseDown={() => setDraft(null)}>
          <form
            className="drawer"
            autoComplete="off"
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => onFormEnter(event, () => void commit(draft))}
            onSubmit={(event) => {
              event.preventDefault()
              void commit(draft)
            }}
          >
            <header>
              <h2>{draft.id ? 'Editar vino' : 'Nuevo vino'}</h2>
              <button type="button" className="btn btn-text" onClick={() => setDraft(null)}>
                Cerrar
              </button>
            </header>
            <div className="form-grid">
              <label className="field wide">
                <span>Nombre</span>
                <input
                  ref={nameRef}
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="Malbec Reserva"
                />
              </label>
              <label className="field">
                <span>Bodega</span>
                <input
                  value={draft.winery}
                  onChange={(event) => setDraft({ ...draft, winery: event.target.value })}
                  placeholder="Bodega del Alto"
                />
              </label>
              <label className="field">
                <span>Varietal</span>
                <input
                  value={draft.varietal}
                  onChange={(event) => setDraft({ ...draft, varietal: event.target.value })}
                  placeholder="Malbec"
                />
              </label>
              <label className="field">
                <span>Tipo</span>
                <select
                  value={draft.type}
                  onChange={(event) => setDraft({ ...draft, type: event.target.value as WineType })}
                >
                  {WINE_TYPES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Cosecha</span>
                <input
                  value={draft.vintage}
                  onChange={(event) => setDraft({ ...draft, vintage: event.target.value })}
                  placeholder="2022"
                />
              </label>
              <label className="field">
                <span>Volumen (ml)</span>
                <input
                  ref={volumeRef}
                  inputMode="numeric"
                  value={draft.volumeMl}
                  onChange={(event) => setDraft({ ...draft, volumeMl: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Precio</span>
                <input
                  ref={priceRef}
                  inputMode="decimal"
                  value={draft.price}
                  onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                  placeholder="8500"
                />
              </label>
              <label className="field">
                <span>Stock</span>
                <input
                  ref={stockRef}
                  inputMode="numeric"
                  value={draft.stock}
                  onChange={(event) => setDraft({ ...draft, stock: event.target.value })}
                />
              </label>
              <label className="field wide">
                <span>Descripción</span>
                <textarea
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  placeholder="Sale en el PDF si la dejás activada al exportar."
                />
              </label>
              <div className="field wide">
                <span>Foto</span>
                <div className="photo-row">
                  <div className={draft.imagePreview ? 'photo-preview' : 'photo-preview empty'}>
                    {draft.imagePreview ? <img src={draft.imagePreview} alt="" /> : <span>Sin foto</span>}
                  </div>
                  <div>
                    <div className="row-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => void pickPhoto()}>
                        Elegir foto
                      </button>
                      {draft.imagePreview && (
                        <button
                          type="button"
                          className="btn btn-text"
                          onClick={() => setDraft({ ...draft, imageMode: 'clear', imagePngBase64: '', imagePreview: '' })}
                        >
                          Quitar foto
                        </button>
                      )}
                    </div>
                    <p className="hint">
                      Opcional. Si la botella está sobre fondo blanco, se quita ese blanco y la etiqueta queda.
                    </p>
                  </div>
                </div>
              </div>
              <label className="check wide">
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(event) => setDraft({ ...draft, published: event.target.checked })}
                />
                <span>Mostrar en el catálogo</span>
              </label>
            </div>
            {formError && <p className="form-error">{formError}</p>}
            <div className="row-actions spread">
              {draft.id ? (
                <button
                  type="button"
                  className="btn btn-text danger"
                  onClick={() => {
                    const current = products.find((product) => product.id === draft.id)
                    if (current) setPendingDelete(current)
                  }}
                >
                  Eliminar
                </button>
              ) : (
                <span />
              )}
              <div className="row-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {pendingDelete && (
        <Dialog
          title="¿Eliminar este vino?"
          body={`${pendingDelete.name} sale del stock y del próximo PDF.`}
          confirmLabel="Eliminar"
          danger
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const id = pendingDelete.id
            setPendingDelete(null)
            setDraft(null)
            void onDelete(id)
          }}
        />
      )}
    </div>
  )
}
