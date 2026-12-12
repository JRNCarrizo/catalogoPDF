import type { Product, Settings } from '@shared/types'
import { formatMoney } from '@shared/format'

interface HomeProps {
  products: Product[]
  settings: Settings
  onNavigate: (view: 'stock' | 'catalog') => void
  onAdd: () => void
  onClearSamples: () => void
}

export function Home({ products, settings, onNavigate, onAdd, onClearSamples }: HomeProps) {
  const bottles = products.reduce((sum, product) => sum + product.stock, 0)
  const listed = products.filter((product) => product.published).length
  const value = products.reduce((sum, product) => sum + product.stock * product.price, 0)
  const samples = products.some((product) => product.sample)
  const low = products
    .filter((product) => product.stock <= 2)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'es'))

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Tu stock</p>
          <h1>{settings.businessName}</h1>
          <p className="lede">{settings.tagline || 'Cargá los vinos y armá la lista para compartir.'}</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={() => onNavigate('catalog')}>
            Ver catálogo
          </button>
          <button type="button" className="btn btn-primary" onClick={onAdd}>
            Agregar vino
          </button>
        </div>
      </header>

      {samples && (
        <div className="note">
          <p>
            Hay vinos de ejemplo para que veas cómo queda. Si exportás el PDF ahora, van a salir en la lista.
          </p>
          <button type="button" className="btn btn-ghost" onClick={onClearSamples}>
            Borrar ejemplos
          </button>
        </div>
      )}

      <section className="stats">
        <article>
          <span>Vinos cargados</span>
          <strong>{products.length}</strong>
        </article>
        <article>
          <span>Botellas</span>
          <strong>{bottles}</strong>
        </article>
        <article>
          <span>Valor del stock</span>
          <strong>{formatMoney(value, settings.currency)}</strong>
        </article>
        <article>
          <span>En el catálogo</span>
          <strong>{listed}</strong>
        </article>
      </section>

      {products.length === 0 ? (
        <section className="panel empty">
          <h2>Todavía no hay vinos</h2>
          <p>Cargá el primero con el nombre, la bodega y el precio. Después armás el PDF y lo mandás.</p>
          <button type="button" className="btn btn-primary" onClick={onAdd}>
            Cargar un vino
          </button>
        </section>
      ) : (
        <section className="panel">
          <div className="panel-head">
            <h2>Por reponer</h2>
            <button type="button" className="btn btn-text" onClick={() => onNavigate('stock')}>
              Ir al stock
            </button>
          </div>
          {low.length === 0 ? (
            <p className="muted">Ningún vino está en 2 botellas o menos.</p>
          ) : (
            <ul className="low-list">
              {low.map((product) => (
                <li key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <span>{product.winery || product.varietal || 'Sin bodega'}</span>
                  </div>
                  <em className={product.stock === 0 ? 'out' : ''}>
                    {product.stock === 0 ? 'Sin stock' : `${product.stock} ${product.stock === 1 ? 'botella' : 'botellas'}`}
                  </em>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
