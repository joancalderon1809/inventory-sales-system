import { LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BrowserRouter, HashRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { api, getToken, IN_BROWSER, setToken, useData } from './api'
import { PageState } from './components/ui'
import { ROLE } from './format'
import { Access, Mark } from './pages/Access'
import { Products } from './pages/Products'
import { Reports } from './pages/Reports'
import { Sales } from './pages/Sales'
import { Sell } from './pages/Sell'
import { Staff } from './pages/Staff'
import { Till } from './pages/Till'
import { SessionContext, useMe, type Me } from './session'

function Shell() {
  const { data: me, error, reload } = useData<Me>('/me')
  if (!me) return <PageState error={error} retry={reload} />
  return (
    <SessionContext value={me}>
      <div className="shell">
        <header className="top">
          <p className="brand"><Mark /> {me.store}</p>
          <nav aria-label="Principal">
            <NavLink to="/" end>Vender</NavLink><NavLink to="/productos">Productos</NavLink><NavLink to="/ventas">Ventas</NavLink><NavLink to="/caja">Caja</NavLink>
            {me.role === 'owner' && <><NavLink to="/resultados">Resultados</NavLink><NavLink to="/personal">Personal</NavLink></>}
          </nav>
          <div className="account"><span title={ROLE[me.role]}>{me.name}</span><button className="icon" aria-label="Salir" title="Salir" onClick={() => { void api('POST', '/auth/logout').catch(() => {}).finally(() => setToken(null)) }}><LogOut size={16} /></button></div>
        </header>
        <main><Outlet /></main>
      </div>
    </SessionContext>
  )
}

const OwnerOnly = () => (useMe().role === 'owner' ? <Outlet /> : <Navigate to="/" replace />)

export function App() {
  const [signedIn, setSignedIn] = useState(Boolean(getToken()))
  useEffect(() => {
    const update = () => setSignedIn(Boolean(getToken()))
    addEventListener('session', update)
    addEventListener('storage', update)
    return () => { removeEventListener('session', update); removeEventListener('storage', update) }
  }, [])
  const Router = IN_BROWSER ? HashRouter : BrowserRouter
  return (
    <Router>
      <Routes>
        <Route path="/invitacion/:token" element={signedIn ? <Navigate to="/" replace /> : <Access key="invite" mode="invite" />} />
        {signedIn ? (
          <Route element={<Shell />}>
            <Route index element={<Sell />} />
            <Route path="/productos" element={<Products />} />
            <Route path="/ventas" element={<Sales />} />
            <Route path="/caja" element={<Till />} />
            <Route element={<OwnerOnly />}><Route path="/resultados" element={<Reports />} /><Route path="/personal" element={<Staff />} /></Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        ) : (
          <><Route path="/registro" element={<Access key="register" mode="register" />} /><Route path="*" element={<Access key="login" mode="login" />} /></>
        )}
      </Routes>
    </Router>
  )
}
