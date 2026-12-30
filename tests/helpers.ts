import { readFile } from 'node:fs/promises'
import { createApp } from '../src/server/app'
import { embeddedDb, migrate } from '../src/server/db'
import { postgresDb } from '../src/server/postgres'

const testUrl = process.env.TEST_DATABASE_URL

/** A clean database per test file. Uses a real PostgreSQL server when TEST_DATABASE_URL is set. */
export async function startApp() {
  const db = testUrl ? postgresDb(testUrl) : await embeddedDb()
  if (testUrl) await db.exec('drop schema public cascade; create schema public;')
  await migrate(db, [{ name: '001_initial.sql', sql: await readFile('migrations/001_initial.sql', 'utf8') }])
  const app = createApp(db, { passwordIterations: 1000 })

  async function call(method: string, path: string, token = '', body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    return { status: response.status, data: text ? JSON.parse(text) : null }
  }

  const password = 'clave-de-prueba'
  const register = async (name: string) =>
    (await call('POST', '/auth/register', '', { name, email: `${name}@prueba.pe`, password, store: `Bodega de ${name}` })).data.token as string
  const join = async (owner: string, name: string) => {
    const invitation = await call('POST', '/invitations', owner, { email: `${name}@prueba.pe`, role: 'cashier' })
    return (await call('POST', '/auth/accept-invite', '', { token: invitation.data.token, name, password })).data.token as string
  }
  const product = async (token: string, name: string, extra = {}) =>
    (await call('POST', '/products', token, { name, category: 'Abarrotes', barcode: null, unit: 'unit', price: 5, minimum: 0, ...extra })).data.id as string
  const buy = (token: string, id: string, quantity: number, unitCost: number) => call('POST', `/products/${id}/purchase`, token, { quantity, unitCost })
  const sell = (token: string, items: [string, number][], payment = 'cash', requestId: string = crypto.randomUUID()) =>
    call('POST', '/sales', token, { requestId, payment, items: items.map(([productId, quantity]) => ({ productId, quantity })) })
  const find = async (token: string, id: string) => (await call('GET', '/products', token)).data.find((p: any) => p.id === id)

  return { db, app, call, register, join, product, buy, sell, find, password }
}
