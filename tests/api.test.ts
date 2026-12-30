import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addDays, today } from '../src/domain/dates'
import { SAMPLE_LOGIN, seed } from '../src/server/seed'
import { startApp } from './helpers'

let t: Awaited<ReturnType<typeof startApp>>
let owner: string, cashier: string
beforeAll(async () => {
  t = await startApp()
  owner = await t.register('ana')
  cashier = await t.join(owner, 'beto')
})
afterAll(() => t.db.close())

describe('ventas', () => {
  it('pide abrir la caja', async () => {
    const id = await t.product(owner, 'Sin caja')
    await t.buy(owner, id, 5, 1)
    expect(await t.sell(cashier, [[id, 1]])).toMatchObject({ status: 409, data: { error: 'Abre la caja antes de vender.' } })
    expect((await t.call('POST', '/till/open', cashier, { openingCash: 50 })).status).toBe(201)
    expect((await t.call('POST', '/till/open', owner, { openingCash: 50 })).status).toBe(409)
  })

  it('descuenta el stock y usa el precio guardado, no el que manda el navegador', async () => {
    const id = await t.product(owner, 'Arroz', { unit: 'kg', price: 4.5 })
    await t.buy(owner, id, 10, 3)
    const sale = await t.call('POST', '/sales', cashier, { requestId: crypto.randomUUID(), payment: 'yape', items: [{ productId: id, quantity: 1.5, price: 0.01 }] })
    expect(sale.data.total).toBe(6.75)
    expect((await t.find(owner, id)).stock).toBe(8.5)
  })

  it('si falta stock de un producto, no vende ninguno', async () => {
    const a = await t.product(owner, 'Hay'), b = await t.product(owner, 'Falta')
    await t.buy(owner, a, 5, 1)
    await t.buy(owner, b, 1, 1)
    expect((await t.sell(cashier, [[a, 2], [b, 2]])).data.error).toBe('Solo quedan 1 unidades de Falta.')
    expect((await t.find(owner, a)).stock).toBe(5)
  })

  it('dos cajeros no venden la misma última unidad', async () => {
    const id = await t.product(owner, 'Última')
    await t.buy(owner, id, 1, 1)
    const results = await Promise.all([t.sell(owner, [[id, 1]]), t.sell(cashier, [[id, 1]])])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect((await t.find(owner, id)).stock).toBe(0)
  })

  it('reintentar la misma venta no cobra dos veces', async () => {
    const id = await t.product(owner, 'Reintento')
    await t.buy(owner, id, 5, 1)
    const request = crypto.randomUUID()
    const first = await t.sell(cashier, [[id, 1]], 'cash', request), second = await t.sell(cashier, [[id, 1]], 'cash', request)
    expect(second.data.number).toBe(first.data.number)
    expect((await t.find(owner, id)).stock).toBe(4)
  })

  it('no vende media unidad de algo que va entero', async () => {
    const id = await t.product(owner, 'Entero')
    await t.buy(owner, id, 5, 1)
    expect((await t.sell(cashier, [[id, 0.5]])).status).toBe(400)
  })
})

describe('inventario', () => {
  it('el costo promedio cambia con cada compra', async () => {
    const id = await t.product(owner, 'Promedio')
    await t.buy(owner, id, 10, 2)
    await t.buy(owner, id, 30, 4)
    expect((await t.find(owner, id)).cost).toBe(3.5)
  })

  it('el historial explica el stock', async () => {
    const id = await t.product(owner, 'Historial')
    await t.buy(owner, id, 10, 1)
    await t.sell(cashier, [[id, 3]])
    await t.call('POST', `/products/${id}/waste`, cashier, { quantity: 1, reason: 'Roto' })
    await t.call('POST', `/products/${id}/count`, owner, { counted: 5, reason: 'Conteo' })
    const { data } = await t.call('GET', `/products/${id}/movements`, owner)
    expect(data.map((m: any) => [m.kind, m.quantity, m.balance])).toEqual([['count', -1, 5], ['waste', -1, 6], ['sale', -3, 7], ['purchase', 10, 10]])
  })

  it('no repite nombres ni códigos de barras', async () => {
    await t.product(owner, 'Leche', { barcode: '775' })
    const create = (name: string, barcode: string | null) => t.call('POST', '/products', owner, { name, category: 'X', barcode, unit: 'unit', price: 1, minimum: 0 })
    expect((await create('LECHE', null)).status).toBe(409)
    expect((await create('Otra', '775')).data.error).toBe('Ese código de barras ya es de otro producto.')
  })
})

describe('permisos', () => {
  it('el cajero vende, pero no ve costos ni ganancias', async () => {
    const list = (await t.call('GET', '/products', cashier)).data
    expect(list.every((p: any) => p.cost === null)).toBe(true)
    for (const [method, path] of [['GET', `/report?from=${today()}&to=${today()}`], ['GET', '/till/history'], ['GET', '/members'], ['POST', '/products']]) expect((await t.call(method, path, cashier, method === 'POST' ? {} : undefined)).status).toBe(403)
  })

  it('un negocio no toca los productos de otro', async () => {
    const id = await t.product(owner, 'Mío')
    const outsider = await t.register('carla')
    expect((await t.call('DELETE', `/products/${id}`, outsider)).status).toBe(404)
    expect((await t.call('GET', `/products/${id}/movements`, outsider)).data).toEqual([])
    expect((await t.call('GET', '/products', outsider)).data).toEqual([])
  })

  it('quitar el acceso corta la sesión', async () => {
    const former = await t.join(owner, 'dora')
    const { data } = await t.call('GET', '/me', former)
    await t.call('PATCH', `/members/${data.id}`, owner, { active: false })
    expect((await t.call('GET', '/products', former)).status).toBe(401)
  })
})

describe('caja', () => {
  it('cuadra el efectivo y descuenta ventas anuladas, retiros y pagos digitales', async () => {
    const shop = await t.register('elsa')
    const id = await t.product(shop, 'Pan', { price: 10 })
    await t.buy(shop, id, 50, 6)
    await t.call('POST', '/till/open', shop, { openingCash: 100 })
    await t.sell(shop, [[id, 2]], 'cash')
    await t.sell(shop, [[id, 3]], 'yape')
    await t.sell(shop, [[id, 1]], 'cash')
    const day = `from=${today()}&to=${today()}`
    const [last] = (await t.call('GET', `/sales?${day}`, shop)).data
    expect((await t.call('POST', `/sales/${last.id}/void`, shop, { reason: 'Error' })).status).toBe(204)
    expect((await t.call('POST', `/sales/${last.id}/void`, shop, { reason: 'Error' })).status).toBe(409)
    await t.call('POST', '/till/movements', shop, { amount: -30, reason: 'Pago a proveedor' })
    expect((await t.call('POST', '/till/movements', shop, { amount: -500, reason: 'Demasiado' })).status).toBe(409)

    expect((await t.find(shop, id)).stock).toBe(45)
    expect((await t.call('GET', `/report?${day}`, shop)).data).toMatchObject({ revenue: 50, profit: 20, salesCount: 2 })
    expect((await t.call('POST', '/till/close', shop, { countedCash: 88 })).data).toEqual({ expected: 90, counted: 88, difference: -2 })
    expect((await t.sell(shop, [[id, 1]])).status).toBe(409)
  })
})

it('los datos de ejemplo cuadran: el stock es la suma de sus movimientos', async () => {
  await seed(t.db, 1000)
  await seed(t.db, 1000)
  const { data } = await t.call('POST', '/auth/login', '', SAMPLE_LOGIN)
  const products = (await t.call('GET', '/products', data.token)).data
  expect(products.length).toBe(16)
  expect(products.every((p: any) => p.stock >= 0)).toBe(true)
  const wrong = await t.db.query(`select p.name from products p join stock_movements m on m.product_id = p.id group by p.id having sum(m.quantity) <> p.stock`)
  expect(wrong).toEqual([])
  const report = (await t.call('GET', `/report?from=${addDays(today(), -30)}&to=${today()}`, data.token)).data
  expect(report.days).toHaveLength(31)
  expect(report.revenue).toBeCloseTo(report.payments.reduce((sum: number, p: any) => sum + p.total, 0), 2)
})
