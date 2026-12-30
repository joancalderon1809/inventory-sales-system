import { useState } from 'react'
import { today } from '../../domain/dates'
import type { Sale } from '../../domain/types'
import { api, useData } from '../api'
import { Field, FormDialog, PageState } from '../components/ui'
import { dateTime, number, PAYMENT, soles } from '../format'
import { useMe } from '../session'

export function Sales() {
  const owner = useMe().role === 'owner'
  const [date, setDate] = useState(today())
  const { data, error, reload } = useData<Sale[]>(`/sales?from=${date}&to=${date}`)
  const [voiding, setVoiding] = useState<Sale | null>(null)
  const valid = data?.filter((s) => !s.voidedAt) ?? []
  return (
    <>
      <header className="page-head"><h1>Ventas</h1><div className="filters"><input type="date" value={date} max={today()} aria-label="Día" onChange={(e) => e.target.value && setDate(e.target.value)} /></div></header>
      {!data ? <PageState error={error} retry={reload} /> : data.length === 0 ? <div className="state"><p>No hubo ventas este día.</p></div> : (
        <>
          <p className="legend">{valid.length === 1 ? '1 venta' : `${valid.length} ventas`} por {soles(valid.reduce((sum, s) => sum + s.total, 0))}.</p>
          <div className="table-scroll"><table>
            <thead><tr><th>N.º</th><th>Hora</th><th>Productos</th><th>Atendió</th><th>Pago</th><th className="num">Total</th>{owner && <th><span className="hidden">Acciones</span></th>}</tr></thead>
            <tbody>{data.map((s) => (
              <tr key={s.id} className={s.voidedAt ? 'voided' : ''}>
                <td>{s.number}</td><td>{dateTime(s.createdAt)}</td><td className="wrap">{s.items.map((i) => `${number(i.quantity)} × ${i.name}`).join(', ')}</td><td>{s.userName}</td><td>{PAYMENT[s.payment]}</td><td className="num">{soles(s.total)}</td>
                {owner && <td className="num">{s.voidedAt ? <small title={s.voidReason ?? ''}>Anulada</small> : date === today() && <button className="danger" onClick={() => setVoiding(s)}>Anular</button>}</td>}
              </tr>
            ))}</tbody>
          </table></div>
        </>
      )}
      {voiding && (
        <FormDialog title={`Anular la venta ${voiding.number}`} action="Anular venta" onClose={() => setVoiding(null)} onSubmit={async (v) => { await api('POST', `/sales/${voiding.id}/void`, v); await reload() }}>
          <p>Los productos vuelven al stock. {voiding.payment === 'cash' ? `Devuelve ${soles(voiding.total)} al cliente.` : `Devuelve ${soles(voiding.total)} por ${PAYMENT[voiding.payment]}.`}</p>
          <Field label="Motivo"><input name="reason" required maxLength={160} autoFocus /></Field>
        </FormDialog>
      )}
    </>
  )
}
