import { useState } from 'react'
import { cents } from '../../domain/money'
import type { ClosedShift, Shift } from '../../domain/types'
import { api, useData } from '../api'
import { Dialog, Field, FormDialog, PageState } from '../components/ui'
import { dateTime, PAYMENT, signed, soles } from '../format'
import { useMe } from '../session'

type Result = { expected: number; counted: number; difference: number }
const verdict = (difference: number) => (difference === 0 ? 'Cuadra' : difference > 0 ? `Sobran ${soles(difference)}` : `Faltan ${soles(-difference)}`)

export function Till() {
  const owner = useMe().role === 'owner'
  const { data, error, reload } = useData<{ shift: Shift | null }>('/till')
  const [dialog, setDialog] = useState<'open' | 'in' | 'out' | 'close' | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [closes, setCloses] = useState(0)
  if (!data) return <PageState error={error} retry={reload} />
  const { shift } = data
  const cash = shift?.sales.find((s) => s.payment === 'cash')?.total ?? 0
  const moved = shift?.movements.reduce((sum, m) => sum + m.amount, 0) ?? 0
  const send = (path: string, body: object) => async () => { await api('POST', path, body); await reload() }
  return (
    <>
      <header className="page-head"><h1>Caja</h1>
        {shift ? <div className="head-actions"><button onClick={() => setDialog('in')}>Ingresar dinero</button><button onClick={() => setDialog('out')}>Retirar dinero</button><button className="primary" onClick={() => setDialog('close')}>Cerrar caja</button></div>
          : <button className="primary" onClick={() => setDialog('open')}>Abrir caja</button>}
      </header>
      {!shift ? <p className="legend">La caja está cerrada. Ábrela para empezar a vender.</p> : (
        <>
          <p className="legend">Abierta por {shift.openedBy}, {dateTime(shift.openedAt)}</p>
          <div className="till">
            <section className="block"><h2>Efectivo en caja</h2>
              <dl className="sums"><div><dt>Al abrir</dt><dd>{soles(shift.openingCash)}</dd></div><div><dt>Ventas en efectivo</dt><dd>{soles(cash)}</dd></div><div><dt>Ingresos y retiros</dt><dd>{signed(moved)}</dd></div><div><dt><strong>Debe haber</strong></dt><dd><strong>{soles(cents(shift.openingCash + cash + moved))}</strong></dd></div></dl>
            </section>
            <section className="block"><h2>Ventas por forma de pago</h2>
              {shift.sales.length === 0 ? <p className="empty">Todavía no hay ventas en esta caja.</p> : <dl className="sums">{shift.sales.map((s) => <div key={s.payment}><dt>{PAYMENT[s.payment]} <span className="count">{s.count}</span></dt><dd>{soles(s.total)}</dd></div>)}</dl>}
            </section>
          </div>
          {shift.movements.length > 0 && <section className="block"><h2>Ingresos y retiros</h2><div className="table-scroll"><table><tbody>{shift.movements.map((m) => <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td>{m.reason}</td><td>{m.userName}</td><td className="num">{signed(m.amount)}</td></tr>)}</tbody></table></div></section>}
        </>
      )}
      {owner && <History key={closes} />}

      {dialog === 'open' && <FormDialog title="Abrir caja" action="Abrir" onClose={() => setDialog(null)} onSubmit={(v) => send('/till/open', { openingCash: Number(v.openingCash) })()}><Field label="Efectivo con el que empiezas (S/)"><input name="openingCash" type="number" min="0" step="0.1" required autoFocus /></Field></FormDialog>}
      {(dialog === 'in' || dialog === 'out') && (
        <FormDialog title={dialog === 'in' ? 'Ingresar dinero' : 'Retirar dinero'} action={dialog === 'in' ? 'Ingresar' : 'Retirar'} onClose={() => setDialog(null)} onSubmit={(v) => send('/till/movements', { amount: Number(v.amount) * (dialog === 'in' ? 1 : -1), reason: v.reason })()}>
          <Field label="Monto (S/)"><input name="amount" type="number" min="0.1" step="0.1" required autoFocus /></Field><Field label="Motivo"><input name="reason" required maxLength={160} placeholder={dialog === 'in' ? 'Sencillo para vueltos' : 'Pago a proveedor'} /></Field>
        </FormDialog>
      )}
      {dialog === 'close' && (
        <FormDialog title="Cerrar caja" action="Cerrar caja" onClose={() => setDialog(null)} onSubmit={async (v) => { setResult(await api<Result>('POST', '/till/close', { countedCash: Number(v.countedCash), note: v.note })); setCloses(closes + 1); await reload() }}>
          <p>Cuenta los billetes y monedas antes de escribir el monto.</p>
          <Field label="Efectivo contado (S/)"><input name="countedCash" type="number" min="0" step="0.1" required autoFocus /></Field><Field label="Nota (opcional)"><input name="note" maxLength={300} /></Field>
        </FormDialog>
      )}
      {result && <Dialog title="Caja cerrada" onClose={() => setResult(null)}><dl className="sums"><div><dt>Debía haber</dt><dd>{soles(result.expected)}</dd></div><div><dt>Contaste</dt><dd>{soles(result.counted)}</dd></div><div><dt>Resultado</dt><dd className={result.difference < 0 ? 'bad' : ''}>{verdict(result.difference)}</dd></div></dl></Dialog>}
    </>
  )
}

function History() {
  const { data } = useData<ClosedShift[]>('/till/history')
  if (!data?.length) return null
  return (
    <section className="block"><h2>Cierres anteriores</h2><div className="table-scroll"><table>
      <thead><tr><th>Cierre</th><th>Cerró</th><th className="num">Debía haber</th><th className="num">Contado</th><th>Resultado</th><th>Nota</th></tr></thead>
      <tbody>{data.map((s) => { const difference = cents(s.countedCash - s.expectedCash); return <tr key={s.id}><td>{dateTime(s.closedAt)}</td><td>{s.closedBy}</td><td className="num">{soles(s.expectedCash)}</td><td className="num">{soles(s.countedCash)}</td><td className={difference < 0 ? 'bad' : ''}>{verdict(difference)}</td><td className="wrap">{s.note}</td></tr> })}</tbody>
    </table></div></section>
  )
}
