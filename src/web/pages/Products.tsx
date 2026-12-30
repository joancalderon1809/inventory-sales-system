import { Plus } from 'lucide-react'
import { useState } from 'react'
import { averageCost } from '../../domain/money'
import type { Movement, Product } from '../../domain/types'
import { api, useData } from '../api'
import { ConfirmButton, Dialog, ErrorNote, Field, FormDialog, options, PageState, useAction } from '../components/ui'
import { dateTime, KIND, number, quantity, soles, UNIT } from '../format'
import { useMe } from '../session'

type Dialogs = { kind: 'form'; product?: Product } | { kind: 'detail' | 'purchase' | 'waste' | 'count'; product: Product } | null

export function Products() {
  const owner = useMe().role === 'owner'
  const { data, error, reload } = useData<Product[]>('/products')
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [onlyLow, setOnlyLow] = useState(false)
  if (!data) return <PageState error={error} retry={reload} />
  const low = data.filter((p) => p.stock <= p.minimum)
  const close = () => setDialog(null)
  const categories = [...new Set(data.map((p) => p.category))].sort()
  const step = (p: Product) => (p.unit === 'kg' ? '0.001' : '1')
  const post = (product: Product, action: string, body: object) => async () => { await api('POST', `/products/${product.id}/${action}`, body); await reload() }

  return (
    <>
      <header className="page-head"><h1>Productos</h1>
        <div className="head-actions">
          {low.length > 0 && <button aria-pressed={onlyLow} onClick={() => setOnlyLow(!onlyLow)}>{onlyLow ? 'Ver todos' : `Por reponer (${low.length})`}</button>}
          {owner && <button className="primary" onClick={() => setDialog({ kind: 'form' })}><Plus size={16} /> Nuevo producto</button>}
        </div>
      </header>
      {data.length === 0 ? <div className="state"><p>Todavía no hay productos.</p></div> : (
        <div className="table-scroll"><table>
          <thead><tr><th>Producto</th><th>Categoría</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Precio</th>{owner && <><th className="num">Costo</th><th className="num">Margen</th></>}<th><span className="hidden">Acciones</span></th></tr></thead>
          <tbody>
            {(onlyLow ? low : data).map((p) => (
              <tr key={p.id}>
                <td className="wrap"><button className="row-link" onClick={() => setDialog({ kind: 'detail', product: p })}>{p.name}</button>{p.stock <= 0 ? <span className="tag gone">Agotado</span> : p.stock <= p.minimum && <span className="tag">Reponer</span>}</td>
                <td>{p.category}</td><td className="num">{quantity(p.stock, p.unit)}</td><td className="num">{number(p.minimum)}</td><td className="num">{soles(p.price)}</td>
                {owner && <><td className="num">{soles(p.cost!)}</td><td className="num">{p.price > 0 && p.cost! > 0 ? `${Math.round((1 - p.cost! / p.price) * 100)}%` : '–'}</td></>}
                <td className="num">{owner ? <button onClick={() => setDialog({ kind: 'purchase', product: p })}>Comprar</button> : <button onClick={() => setDialog({ kind: 'waste', product: p })}>Merma</button>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}

      {dialog?.kind === 'form' && (
        <FormDialog title={dialog.product ? 'Editar producto' : 'Nuevo producto'} action="Guardar" onClose={close} onSubmit={async (v) => {
          await api(dialog.product ? 'PUT' : 'POST', dialog.product ? `/products/${dialog.product.id}` : '/products', { ...v, price: Number(v.price), minimum: Number(v.minimum) })
          await reload()
        }}>
          <div className="grid">
            <Field label="Nombre" wide><input name="name" defaultValue={dialog.product?.name} required maxLength={120} autoFocus /></Field>
            <Field label="Categoría"><input name="category" list="categories" defaultValue={dialog.product?.category} required maxLength={60} /></Field>
            <Field label="Se vende por"><select name="unit" defaultValue={dialog.product?.unit}>{options(UNIT)}</select></Field>
            <Field label="Precio de venta (S/)"><input name="price" type="number" min="0" step="0.01" defaultValue={dialog.product?.price} required /></Field>
            <Field label="Avisar cuando queden"><input name="minimum" type="number" min="0" step="0.001" defaultValue={dialog.product?.minimum ?? 0} required /></Field>
            <Field label="Código de barras (opcional)" wide><input name="barcode" defaultValue={dialog.product?.barcode ?? ''} maxLength={40} /></Field>
          </div>
          <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </FormDialog>
      )}
      {dialog?.kind === 'purchase' && <Purchase product={dialog.product} onClose={close} onSaved={reload} />}
      {dialog?.kind === 'waste' && (
        <FormDialog title={`Merma de ${dialog.product.name}`} action="Registrar merma" onClose={close} onSubmit={(v) => post(dialog.product, 'waste', { quantity: Number(v.quantity), reason: v.reason })()}>
          <Field label={`Cantidad perdida, de ${quantity(dialog.product.stock, dialog.product.unit)}`}><input name="quantity" type="number" min={step(dialog.product)} max={dialog.product.stock} step={step(dialog.product)} required autoFocus /></Field>
          <Field label="Motivo"><input name="reason" required maxLength={160} placeholder="Se malogró, venció, se rompió" /></Field>
        </FormDialog>
      )}
      {dialog?.kind === 'count' && (
        <FormDialog title={`Conteo de ${dialog.product.name}`} action="Corregir stock" onClose={close} onSubmit={(v) => post(dialog.product, 'count', { counted: Number(v.counted), reason: v.reason })()}>
          <p>El sistema dice que hay {quantity(dialog.product.stock, dialog.product.unit)}.</p>
          <Field label="¿Cuánto contaste?"><input name="counted" type="number" min="0" step={step(dialog.product)} required autoFocus /></Field>
          <Field label="Nota (opcional)"><input name="reason" maxLength={160} /></Field>
        </FormDialog>
      )}
      {dialog?.kind === 'detail' && <Detail product={dialog.product} owner={owner} onClose={close} open={setDialog} onRemoved={reload} />}
    </>
  )
}

function Purchase({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => Promise<void> }) {
  const [bought, setBought] = useState('')
  const [paid, setPaid] = useState('')
  const amount = Number(bought), unitCost = amount > 0 ? Number(paid) / amount : 0
  const cost = amount > 0 && paid !== '' ? averageCost(product.stock, product.cost ?? 0, amount, unitCost) : null
  return (
    <FormDialog title={`Comprar ${product.name}`} action="Registrar compra" onClose={onClose} onSubmit={async (v) => { await api('POST', `/products/${product.id}/purchase`, { quantity: amount, unitCost, supplier: v.supplier }); await onSaved() }}>
      <div className="grid">
        <Field label={product.unit === 'kg' ? 'Kilos' : 'Unidades'}><input type="number" min={product.unit === 'kg' ? '0.001' : '1'} step={product.unit === 'kg' ? '0.001' : '1'} value={bought} onChange={(e) => setBought(e.target.value)} required autoFocus /></Field>
        <Field label="Pagaste en total (S/)"><input type="number" min="0" step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} required /></Field>
        <Field label="Proveedor (opcional)" wide><input name="supplier" maxLength={120} /></Field>
      </div>
      {cost !== null && <p className={cost >= product.price ? 'error' : 'empty'}>{cost >= product.price ? `Con esta compra te cuesta ${soles(cost)} y lo vendes a ${soles(product.price)}: no ganas nada.` : `El costo promedio queda en ${soles(cost)}. Ganas ${soles(product.price - cost)} por ${product.unit === 'kg' ? 'kilo' : 'unidad'}.`}</p>}
    </FormDialog>
  )
}

function Detail({ product, owner, onClose, open, onRemoved }: { product: Product; owner: boolean; onClose: () => void; open: (dialog: Dialogs) => void; onRemoved: () => Promise<void> }) {
  const { data, error } = useData<Movement[]>(`/products/${product.id}/movements`)
  const removal = useAction()
  return (
    <Dialog side title={product.name} onClose={onClose}>
      <dl className="sums"><div><dt>Stock</dt><dd>{quantity(product.stock, product.unit)}</dd></div><div><dt>Precio</dt><dd>{soles(product.price)}</dd></div>{product.barcode && <div><dt>Código de barras</dt><dd>{product.barcode}</dd></div>}</dl>
      <div className="actions left">
        {owner && <button onClick={() => open({ kind: 'form', product })}>Editar</button>}
        {owner && <button onClick={() => open({ kind: 'count', product })}>Corregir stock</button>}
        <button onClick={() => open({ kind: 'waste', product })}>Merma</button>
        {owner && <ConfirmButton confirm="Sí, quitar" onConfirm={() => removal.run(async () => { await api('DELETE', `/products/${product.id}`); onClose(); await onRemoved() })}>Quitar</ConfirmButton>}
      </div>
      <ErrorNote>{removal.error || error}</ErrorNote>
      <section className="panel-section"><h3>Movimientos</h3>
        {data?.length === 0 && <p className="empty">Todavía no hay movimientos.</p>}
        {data && data.length > 0 && <table><thead><tr><th>Fecha</th><th>Movimiento</th><th className="num">Cantidad</th><th className="num">Quedó</th></tr></thead><tbody>
          {data.map((m) => <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td>{m.kind === 'sale' || m.kind === 'void' ? m.detail : KIND[m.kind]}<small>{m.userName}{m.kind !== 'sale' && m.kind !== 'void' && m.detail && `, ${m.detail}`}</small></td><td className="num">{m.quantity > 0 ? '+' : '−'}{number(Math.abs(m.quantity))}</td><td className="num">{number(m.balance)}</td></tr>)}
        </tbody></table>}
      </section>
    </Dialog>
  )
}
