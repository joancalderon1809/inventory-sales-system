import { Minus, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { cashTotal, cents, grams, lineTotal } from '../../domain/money'
import { PAYMENTS, type Payment, type Product, type Shift } from '../../domain/types'
import { api, useData } from '../api'
import { ErrorNote, Field, PageState, useAction } from '../components/ui'
import { PAYMENT, quantity as formatQuantity, soles } from '../format'

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Sell() {
  const products = useData<Product[]>('/products')
  const till = useData<{ shift: Shift | null }>('/till')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [payment, setPayment] = useState<Payment>('cash')
  const [received, setReceived] = useState('')
  const [done, setDone] = useState('')
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const search = useRef<HTMLInputElement>(null)
  const { busy, error, run } = useAction()
  // A changed cart is a different sale, so it needs its own key.
  useEffect(() => setRequestId(crypto.randomUUID()), [cart, payment])

  if (!products.data || !till.data) return <PageState error={products.error ?? till.error} retry={() => { void products.reload(); void till.reload() }} />
  if (!till.data.shift) return <div className="state"><p>La caja está cerrada.</p><Link to="/caja" className="as-button">Abrir la caja</Link></div>

  const all = products.data
  const byId = new Map(all.map((p) => [p.id, p]))
  const lines = Object.entries(cart).flatMap(([id, amount]) => { const product = byId.get(id); return product ? [{ product, amount, total: lineTotal(product.price, amount) }] : [] })
  const sum = cents(lines.reduce((total, line) => total + line.total, 0))
  const total = payment === 'cash' ? cashTotal(sum) : sum
  const change = received === '' ? null : cents(Number(received) - total)
  const shown = all.filter((p) => (!category || p.category === category) && plain(p.name).includes(plain(query)))
  const categories = [...new Set(all.map((p) => p.category))].sort()

  const add = (product: Product) => {
    setDone('')
    setCart((old) => ({ ...old, [product.id]: Math.min(product.stock, grams((old[product.id] ?? 0) + 1)) }))
  }
  const change1 = (product: Product, amount: number) => setCart((old) => ({ ...old, [product.id]: Math.min(product.stock, Math.max(0, product.unit === 'kg' ? grams(amount) : Math.floor(amount))) }))
  const remove = (id: string) => setCart(({ [id]: _, ...rest }) => rest)

  // Barcode readers type the code and press Enter.
  const scan = (event: FormEvent) => {
    event.preventDefault()
    const match = all.find((p) => p.barcode === query.trim()) ?? (shown.length === 1 ? shown[0] : undefined)
    if (match && match.stock > 0) { add(match); setQuery('') }
  }
  const charge = () => run(async () => {
    const sale = await api<{ number: number; total: number }>('POST', '/sales', { requestId, payment, items: lines.map((l) => ({ productId: l.product.id, quantity: l.amount })) })
    setDone(`Venta ${sale.number} registrada: ${soles(sale.total)}.${change && change > 0 ? ` Vuelto: ${soles(change)}.` : ''}`)
    setCart({})
    setReceived('')
    setPayment('cash')
    search.current?.focus()
    await products.reload()
  })

  return (
    <div className="pos">
      <section aria-label="Productos">
        <form className="search" onSubmit={scan}><Search size={18} /><input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busca un producto o pasa el código de barras" aria-label="Buscar producto" autoFocus /></form>
        <div className="chips">{['', ...categories].map((c) => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>{c || 'Todo'}</button>)}</div>
        <div className="goods">
          {shown.map((p) => (
            <button key={p.id} disabled={p.stock <= 0} onClick={() => add(p)}>
              <span>{p.name}</span>
              <span><b>{soles(p.price)}</b>{p.stock > 0 ? `Hay ${formatQuantity(p.stock, p.unit)}` : 'Agotado'}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 && <p className="empty">{all.length ? 'No hay productos con ese nombre.' : <>Todavía no hay productos. <Link to="/productos">Agrega el primero</Link></>}</p>}
      </section>
      <section className="cart" aria-label="Venta actual">
        <h2>Venta</h2>
        {done && <p className="done" role="status">{done}</p>}
        {lines.length === 0 ? !done && <p className="empty">Toca un producto para agregarlo.</p> : (
          <>
            <ul>
              {lines.map(({ product, amount, total: line }) => (
                <li key={product.id}>
                  <strong>{product.name}</strong><b>{soles(line)}</b>
                  <div className="stepper">
                    <button aria-label={`Menos ${product.name}`} onClick={() => (amount <= (product.unit === 'kg' ? 0.25 : 1) ? remove(product.id) : change1(product, amount - (product.unit === 'kg' ? 0.25 : 1)))}><Minus size={15} /></button>
                    <input type="number" min="0" step={product.unit === 'kg' ? 0.001 : 1} max={product.stock} value={amount || ''} aria-label={`Cantidad de ${product.name}`} onChange={(e) => change1(product, Number(e.target.value))} />
                    <button aria-label={`Más ${product.name}`} disabled={amount >= product.stock} onClick={() => change1(product, amount + (product.unit === 'kg' ? 0.25 : 1))}><Plus size={15} /></button>
                    {product.unit === 'kg' && 'kg'}
                  </div>
                  <button className="icon" aria-label={`Quitar ${product.name}`} onClick={() => remove(product.id)}><X size={15} /></button>
                </li>
              ))}
            </ul>
            <div className="pay" role="group" aria-label="Forma de pago">{PAYMENTS.map((p) => <button key={p} aria-pressed={payment === p} onClick={() => setPayment(p)}>{PAYMENT[p]}</button>)}</div>
            <p className="total"><span>Total{total !== sum && <small>Redondeado a 10 céntimos</small>}</span><b>{soles(total)}</b></p>
            {payment === 'cash' && (
              <div className="change">
                <Field label="Recibido (S/)"><input type="number" min="0" step="0.1" value={received} onChange={(e) => setReceived(e.target.value)} /></Field>
                <p>{change !== null && (change >= 0 ? <>Vuelto<b>{soles(change)}</b></> : <span className="bad">Falta<b>{soles(-change)}</b></span>)}</p>
              </div>
            )}
            <button className="primary" disabled={busy || lines.some((l) => l.amount <= 0) || (payment === 'cash' && change !== null && change < 0)} onClick={charge}>Cobrar {soles(total)}</button>
          </>
        )}
        <ErrorNote>{error}</ErrorNote>
      </section>
    </div>
  )
}
