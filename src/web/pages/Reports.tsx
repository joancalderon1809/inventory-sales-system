import { useState } from 'react'
import { addDays, today } from '../../domain/dates'
import type { Report } from '../../domain/types'
import { useData } from '../api'
import { PageState } from '../components/ui'
import { PAYMENT, quantity, shortDate, soles } from '../format'

export function Reports() {
  const [days, setDays] = useState(30)
  const { data, error, reload } = useData<Report>(`/report?from=${addDays(today(), 1 - days)}&to=${today()}`)
  return (
    <>
      <header className="page-head"><h1>Resultados</h1><div className="filters"><select value={days} aria-label="Periodo" onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90].map((d) => <option key={d} value={d}>Últimos {d} días</option>)}</select></div></header>
      {!data ? <PageState error={error} retry={reload} /> : data.salesCount === 0 ? <div className="state"><p>No hubo ventas en este periodo.</p></div> : (
        <>
          <dl className="figures">
            <div><dt>Vendido</dt><dd>{soles(data.revenue)}</dd></div>
            <div><dt>Ganancia sobre el costo</dt><dd>{soles(data.profit)}<small>{Math.round((data.profit / data.revenue) * 100)}% de lo vendido</small></dd></div>
            <div><dt>Venta promedio</dt><dd>{soles(data.revenue / data.salesCount)}<small>{data.salesCount} ventas</small></dd></div>
            <div><dt>Perdido en merma</dt><dd>{soles(data.waste)}</dd></div>
          </dl>
          <DailyChart days={data.days} />
          <div className="split">
            <section className="block"><h2>Lo que más ganancia deja</h2><div className="table-scroll"><table>
              <thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Vendido</th><th className="num">Ganancia</th></tr></thead>
              <tbody>{data.products.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num">{quantity(p.quantity, p.unit)}</td><td className="num">{soles(p.revenue)}</td><td className="num">{soles(p.profit)}</td></tr>)}</tbody>
            </table></div></section>
            <section className="block"><h2>Formas de pago</h2><dl className="sums">{data.payments.map((p) => <div key={p.payment}><dt>{PAYMENT[p.payment]} <span className="count">{Math.round((p.total / data.revenue) * 100)}%</span></dt><dd>{soles(p.total)}</dd></div>)}</dl></section>
          </div>
          <p className="legend">La ganancia no descuenta alquiler, luz, sueldos ni impuestos.</p>
        </>
      )}
    </>
  )
}

function DailyChart({ days }: { days: Report['days'] }) {
  const W = 1100, H = 230, L = 46, B = 24, T = 8
  const top = Math.max(...days.map((d) => d.revenue)) * 1.05
  const step = [50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 50000].find((s) => top / s <= 5) ?? top / 4
  const slot = (W - L) / days.length, width = Math.min(slot * 0.68, 46)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const every = Math.ceil(days.length / 10)
  return (
    <figure className="chart">
      <figcaption>Ventas por día</figcaption>
      <p className="legend"><span className="key sold" /> Vendido <span className="key gain" /> Ganancia</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="bars" role="img" aria-label={`Ventas diarias del ${shortDate(days[0].date)} al ${shortDate(days.at(-1)!.date)}`}>
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid-line" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {days.map((d, i) => {
          const x = L + slot * i + (slot - width) / 2
          return (
            <g key={d.date}><title>{`${shortDate(d.date)}: ${soles(d.revenue)}, ganancia ${soles(d.profit)}`}</title>
              <rect x={L + slot * i} y={T} width={slot} height={H - T - B} style={{ fill: 'transparent' }} />
              <rect x={x} y={y(d.revenue)} width={width} height={Math.max(0, H - B - y(d.revenue))} rx="3" className="back" />
              {d.profit > 0 && <rect x={x} y={y(d.profit)} width={width} height={H - B - y(d.profit)} rx="3" />}
              {(days.length - 1 - i) % every === 0 && <text x={x + width / 2} y={H - 6} textAnchor="middle">{shortDate(d.date)}</text>}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
