import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, IN_BROWSER, setToken } from '../api'
import { ErrorNote, Field, useAction } from '../components/ui'

const SAMPLE = { email: 'rosa@ejemplo.pe', password: 'mi-bodega-2026' }

export function Access({ mode }: { mode: 'login' | 'register' | 'invite' }) {
  const { token } = useParams()
  const navigate = useNavigate()
  const { busy, error, run } = useAction()
  const [sampleBusy, setSampleBusy] = useState(false)
  const enter = (path: string, values: unknown) =>
    run(async () => {
      const session = await api<{ token: string }>('POST', path, values)
      setToken(session.token)
      navigate('/')
    })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    void enter({ login: '/auth/login', register: '/auth/register', invite: '/auth/accept-invite' }[mode], mode === 'invite' ? { ...values, token } : values)
  }
  return (
    <main className="access">
      <div className="access-form">
        <p className="brand"><Mark /> Inventario y ventas</p>
        <h1>{{ login: 'Entra a tu negocio', register: 'Registra tu negocio', invite: 'Únete al negocio' }[mode]}</h1>
        <form className="form" onSubmit={submit}>
          {mode !== 'login' && <Field label="Tu nombre"><input name="name" autoComplete="name" required maxLength={80} /></Field>}
          {mode === 'register' && <Field label="Nombre del negocio"><input name="store" autoComplete="organization" required maxLength={80} /></Field>}
          {mode !== 'invite' && <Field label="Correo"><input name="email" type="email" autoComplete="username" required /></Field>}
          <Field label={mode === 'login' ? 'Contraseña' : 'Contraseña, 10 caracteres o más'}>
            <input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 10} required />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <button className="primary" disabled={busy}>{{ login: 'Entrar', register: 'Registrar negocio', invite: 'Unirme' }[mode]}</button>
        </form>
        <p className="switch">
          {mode === 'login' ? <>¿Primera vez? <Link to="/registro">Registra tu negocio</Link></> : <>¿Ya tienes cuenta? <Link to="/entrar">Entra</Link></>}
        </p>
        {IN_BROWSER && mode !== 'invite' && (
          <div className="sample">
            <button type="button" disabled={busy || sampleBusy} onClick={async () => { setSampleBusy(true); await enter('/auth/login', SAMPLE); setSampleBusy(false) }}>Ver con un negocio de ejemplo</button>
            <p>En esta versión, los datos se guardan solo en este navegador.</p>
          </div>
        )}
      </div>
      <div className="access-art" aria-hidden="true"><Receipt /></div>
    </main>
  )
}

export const Mark = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect width="24" height="24" rx="6" fill="var(--accent)" /><path d="M5 7h2l2 9h8l2-6H8" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>
)

/** A sales ticket: the picture of what the product is for. */
function Receipt() {
  const lines = [['Arroz a granel', '1.5 kg', '6.75'], ['Leche evaporada', '3', '12.60'], ['Huevos', '1 kg', '8.20'], ['Detergente 750 g', '1', '10.50']]
  return (
    <svg viewBox="0 0 400 470" fontFamily="Geist Variable, sans-serif">
      <path d="M20 10H380V446l-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14-20-14-20 14z" fill="#fff" />
      <text x="52" y="66" fontSize="21" fontWeight="650" fill="#0b4a37">Venta 214</text>
      <line x1="52" x2="348" y1="92" y2="92" stroke="#cfe3da" strokeWidth="2" />
      {lines.map(([name, quantity, total], i) => (
        <g key={name} transform={`translate(0 ${130 + i * 46})`} fontSize="16" fill="#26332d"><text x="52">{name}</text><text x="262" textAnchor="end" fill="#6b7a73">{quantity}</text><text x="348" textAnchor="end" fontWeight="560">{total}</text></g>
      ))}
      <line x1="52" x2="348" y1="308" y2="308" stroke="#cfe3da" strokeWidth="2" />
      <text x="52" y="354" fontSize="18" fill="#26332d">Total</text><text x="348" y="358" textAnchor="end" fontSize="32" fontWeight="680" fill="#0b4a37">S/ 38.05</text>
    </svg>
  )
}
