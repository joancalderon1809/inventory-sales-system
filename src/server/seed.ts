import { addDays, today } from '../domain/dates'
import { cashTotal, cents, grams, lineTotal } from '../domain/money'
import { hashPassword } from './crypto'
import type { Db } from './db'

export const SAMPLE_LOGIN = { email: 'rosa@ejemplo.pe', password: 'mi-bodega-2026' }

// name, category, unit, cost, price, minimum, relative demand
const catalogue: [string, string, 'unit' | 'kg', number, number, number, number][] = [
  ['Arroz a granel', 'Abarrotes', 'kg', 3.4, 4.5, 20, 10], ['Azúcar rubia', 'Abarrotes', 'kg', 3.1, 3.9, 15, 7], ['Aceite 900 ml', 'Abarrotes', 'unit', 7.2, 8.9, 12, 6],
  ['Fideos 500 g', 'Abarrotes', 'unit', 2.1, 2.9, 15, 6], ['Atún en lata', 'Abarrotes', 'unit', 4.8, 6.3, 12, 5], ['Lenteja', 'Abarrotes', 'kg', 6.2, 8.5, 8, 3],
  ['Leche evaporada', 'Lácteos', 'unit', 3.5, 4.2, 24, 11], ['Yogur 1 litro', 'Lácteos', 'unit', 5.4, 7.2, 6, 4], ['Queso fresco', 'Lácteos', 'kg', 17, 23, 3, 3],
  ['Huevos', 'Frescos', 'kg', 6.6, 8.2, 10, 9], ['Papa amarilla', 'Frescos', 'kg', 3.2, 4.8, 15, 6], ['Palta', 'Frescos', 'kg', 7, 10.5, 5, 4],
  ['Agua 625 ml', 'Bebidas', 'unit', 0.9, 1.5, 24, 9], ['Gaseosa 3 litros', 'Bebidas', 'unit', 9.4, 12, 8, 5], ['Detergente 750 g', 'Limpieza', 'unit', 7.9, 10.5, 6, 3], ['Papel higiénico x4', 'Limpieza', 'unit', 4.4, 6, 8, 5],
]

/** Same sequence on every run, so the sample is always coherent. */
function sequence(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
}

/** Adds a shop with 30 days of sales. Does nothing if it is already there. */
export async function seed(db: Db, iterations?: number) {
  const [existing] = await db.query('select 1 from users where email = $1', [SAMPLE_LOGIN.email])
  if (existing) return
  const random = sequence(7)
  const passwordHash = await hashPassword(SAMPLE_LOGIN.password, iterations)
  await db.transaction(async (tx) => {
    const [store] = await tx.query(`insert into stores (name) values ('Bodega de ejemplo') returning id`)
    const users: string[] = []
    for (const [name, email, role] of [['Rosa Huamán', SAMPLE_LOGIN.email, 'owner'], ['Luis Campos', 'luis@ejemplo.pe', 'cashier']]) {
      const [user] = await tx.query('insert into users (name, email, password_hash) values ($1, $2, $3) returning id', [name, email, passwordHash])
      await tx.query('insert into memberships (store_id, user_id, role) values ($1, $2, $3)', [store.id, user.id, role])
      users.push(user.id)
    }
    const products: { id: string; name: string; unit: 'unit' | 'kg'; cost: number; price: number; minimum: number; demand: number; stock: number }[] = []
    for (const [name, category, unit, cost, price, minimum, demand] of catalogue) {
      const [{ id }] = await tx.query('insert into products (store_id, name, category, unit, price, cost, minimum) values ($1, $2, $3, $4, $5, $6, $7) returning id', [store.id, name, category, unit, price, cost, minimum])
      products.push({ id, name, unit, cost, price, minimum, demand, stock: 0 })
    }
    type Item = (typeof products)[number]
    const movements: unknown[][] = []
    const move = (product: Item, kind: string, quantity: number, detail: string, at: string, user: string) => {
      product.stock = grams(product.stock + quantity)
      movements.push([product.id, user, kind, quantity, product.stock, product.cost, detail, at])
    }
    const weights = products.reduce((sum, p) => sum + p.demand, 0)
    const pick = () => {
      let point = random() * weights
      return products.find((p) => (point -= p.demand) <= 0) ?? products[0]
    }
    let number = 1
    const sales: unknown[][] = [], items: unknown[][] = []
    for (let day = -30; day < 0; day++) {
      const date = addDays(today(), day)
      const at = (minutes: number) => `${date}T${String(8 + Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}:00-05:00`
      for (const product of products) if (product.stock < product.minimum * (day > -4 ? 0.7 : 1.4)) move(product, 'purchase', product.minimum * 4, 'Mercado mayorista', at(0), users[0])
      const shiftId = crypto.randomUUID()
      const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay())
      let cash = 100
      const daySales: unknown[][] = []
      const visits = Math.round((weekend ? 26 : 18) + random() * 8)
      for (let visit = 0; visit < visits; visit++) {
        const time = at(20 + (visit / visits) * 760), user = users[random() < 0.6 ? 1 : 0]
        const basket = new Map<Item, number>()
        for (let i = 0; i < 1 + Math.floor(random() * 4); i++) {
          const product = pick()
          const quantity = product.unit === 'kg' ? [0.25, 0.5, 1, 1, 1.5, 2][Math.floor(random() * 6)] : 1 + Math.floor(random() * 3)
          if (!basket.has(product) && product.stock >= quantity) basket.set(product, quantity)
        }
        if (!basket.size) continue
        const saleId = crypto.randomUUID()
        const chance = random(), payment = chance < 0.48 ? 'cash' : chance < 0.83 ? 'yape' : chance < 0.94 ? 'plin' : 'card'
        const sum = cents([...basket].reduce((total, [p, q]) => total + lineTotal(p.price, q), 0))
        const total = payment === 'cash' ? cashTotal(sum) : sum
        if (payment === 'cash') cash += total
        daySales.push([saleId, store.id, shiftId, user, number, payment, total, crypto.randomUUID(), time])
        for (const [product, quantity] of basket) {
          items.push([saleId, product.id, product.name, quantity, product.price, product.cost, lineTotal(product.price, quantity)])
          move(product, 'sale', -quantity, `Venta ${number}`, time, user)
        }
        number++
      }
      const fresh = products.filter((p) => ['Palta', 'Huevos', 'Papa amarilla'].includes(p.name) && p.stock > 1)
      if (random() < 0.3 && fresh.length) move(fresh[Math.floor(random() * fresh.length)], 'waste', -0.5, 'Se malogró', at(790), users[0])
      const difference = [0, 0, 0, 0, -0.5, -2, 1][Math.floor(random() * 7)]
      await tx.query('insert into shifts (id, store_id, opened_by, opened_at, opening_cash, closed_by, closed_at, expected_cash, counted_cash) values ($1, $2, $3, $4, 100, $3, $5, $6, $7)',
        [shiftId, store.id, users[1], at(5), at(800), cents(cash), cents(cash + difference)])
      sales.push(...daySales)
    }
    const insert = async (table: string, columns: string, types: string[], rows: unknown[][]) => {
      const values = types.map((type, i) => `$${i + 1}::${type}[]`).join(', ')
      await tx.query(`insert into ${table} (${columns}) select * from unnest(${values})`, types.map((_, i) => rows.map((row) => row[i])))
    }
    await insert('sales', 'id, store_id, shift_id, user_id, number, payment, total, request_id, created_at', ['uuid', 'uuid', 'uuid', 'uuid', 'int', 'text', 'numeric', 'uuid', 'timestamptz'], sales)
    await insert('sale_items', 'sale_id, product_id, name, quantity, price, cost, total', ['uuid', 'uuid', 'text', 'numeric', 'numeric', 'numeric', 'numeric'], items)
    await insert('stock_movements', 'product_id, user_id, kind, quantity, balance, unit_cost, detail, created_at', ['uuid', 'uuid', 'text', 'numeric', 'numeric', 'numeric', 'text', 'timestamptz'], movements)
    for (const product of products) await tx.query('update products set stock = $2 where id = $1', [product.id, product.stock])
    await tx.query('update stores set next_sale_number = $2 where id = $1', [store.id, number])
    await tx.query('insert into shifts (store_id, opened_by, opening_cash) values ($1, $2, 100)', [store.id, users[0]])
  })
}
