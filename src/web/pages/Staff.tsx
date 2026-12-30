import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import type { Member } from '../../domain/types'
import { api, IN_BROWSER, useData } from '../api'
import { Avatar, Dialog, ErrorNote, Field, FormDialog, options, PageState, useAction } from '../components/ui'
import { ROLE } from '../format'
import { useMe } from '../session'

export function Staff() {
  const me = useMe()
  const { data, error, reload } = useData<Member[]>('/members')
  const [inviting, setInviting] = useState(false)
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const action = useAction()
  if (!data) return <PageState error={error} retry={reload} />
  const change = (id: string, values: object) => action.run(async () => { await api('PATCH', `/members/${id}`, values); await reload() })
  return (
    <>
      <header className="page-head"><h1>Personal</h1><button className="primary" onClick={() => setInviting(true)}><UserPlus size={16} /> Invitar</button></header>
      <p className="legend">Los cajeros venden, registran mermas y manejan la caja. No ven costos ni ganancias.</p>
      <ErrorNote>{action.error}</ErrorNote>
      <ul className="members">{data.map((m) => (
        <li key={m.id} className={m.active ? '' : 'off'}><Avatar name={m.name} /><div className="grow"><strong>{m.name}{m.id === me.id && ' (tú)'}</strong><small>{m.email}</small></div>
          {m.id === me.id ? <span>{ROLE[m.role]}</span> : <><select key={m.role} aria-label={`Rol de ${m.name}`} defaultValue={m.role} disabled={!m.active} onChange={(e) => change(m.id, { role: e.target.value })}>{options(ROLE)}</select><button onClick={() => change(m.id, { active: !m.active })}>{m.active ? 'Quitar acceso' : 'Dar acceso'}</button></>}
        </li>
      ))}</ul>
      {inviting && (
        <FormDialog title="Invitar" action="Crear invitación" onClose={() => setInviting(false)} onSubmit={async (v) => {
          const { token } = await api<{ token: string }>('POST', '/invitations', v)
          setCopied(false)
          setLink(`${location.href.split(IN_BROWSER ? '#' : '/personal')[0]}${IN_BROWSER ? '#' : ''}/invitacion/${token}`)
        }}><Field label="Correo"><input name="email" type="email" required autoFocus /></Field><Field label="Rol"><select name="role" defaultValue="cashier">{options(ROLE)}</select></Field></FormDialog>
      )}
      {link && <Dialog title="Invitación lista" onClose={() => setLink('')}><p>Envía este enlace a la persona. Sirve una vez y vence en 7 días.</p><div className="copy"><input readOnly value={link} aria-label="Enlace de invitación" onFocus={(e) => e.target.select()} /><button className="primary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true) }}>{copied ? 'Copiado' : 'Copiar'}</button></div></Dialog>}
    </>
  )
}
