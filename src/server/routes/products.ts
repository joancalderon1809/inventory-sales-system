import { Hono } from 'hono'
import { averageCost, grams } from '../../domain/money'
import type { MovementKind, Product } from '../../domain/types'
import type { Queryable } from '../db'
import { AppError, body, idParam, ownerOnly, type Env, type Session } from '../http'
import * as schema from '../schemas'

const COLUMNS = `id, name, category, barcode, unit, price::float8 as price, cost::float8 as cost, stock::float8 as stock, minimum::float8 as minimum`

/** Locks products in id order, so two sales with the same products cannot block each other. */
export async function lockProducts(tx: Queryable, storeId: string, ids: string[]) {
  const rows = await tx.query<Product & { cost: number }>(
    `select ${COLUMNS} from products where store_id = $1 and id = any($2) and active order by id for update`, [storeId, ids])
  if (rows.length !== new Set(ids).size) throw new AppError(404, 'Uno de los productos ya no está a la venta.')
  return new Map(rows.map((p) => [p.id, p]))
}

/** The only place where stock changes. Each change leaves its movement and the balance after it. */
export async function moveStock(tx: Queryable, session: Session, product: Product & { cost: number }, kind: MovementKind, quantity: number, detail: string, unitCost = product.cost) {
  const balance = grams(product.stock + quantity)
  if (balance < 0) throw new AppError(409, `Solo quedan ${product.stock} ${product.unit === 'kg' ? 'kg' : 'unidades'} de ${product.name}.`)
  await tx.query('update products set stock = $2 where id = $1', [product.id, balance])
  await tx.query('insert into stock_movements (product_id, user_id, kind, quantity, balance, unit_cost, detail) values ($1, $2, $3, $4, $5, $6, $7)',
    [product.id, session.userId, kind, quantity, balance, unitCost, detail])
  product.stock = balance
}

async function rejectDuplicates(tx: Queryable, storeId: string, input: { name: string; barcode: string | null }, id: string | null) {
  const [taken] = await tx.query(
    `select lower(name) = lower($2) as "sameName" from products
      where store_id = $1 and active and id is distinct from $4::uuid and (lower(name) = lower($2) or barcode = $3)`,
    [storeId, input.name, input.barcode, id])
  if (taken) throw new AppError(409, taken.sameName ? 'Ya hay un producto con ese nombre.' : 'Ese código de barras ya es de otro producto.')
}

const checkUnit = (product: Product, quantity: number) => {
  if (product.unit === 'unit' && !Number.isInteger(quantity)) throw new AppError(400, `${product.name} se vende por unidades enteras.`)
}

export const products = new Hono<Env>()
  .get('/', async (c) => {
    const session = c.get('session')
    const rows = await c.get('db').query<Product>(`select ${COLUMNS} from products where store_id = $1 and active order by lower(name)`, [session.storeId])
    return c.json(session.role === 'owner' ? rows : rows.map((p) => ({ ...p, cost: null })))
  })
  .post('/', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.product)
    const id = await c.get('db').transaction(async (tx) => {
      await rejectDuplicates(tx, session.storeId, input, null)
      const [row] = await tx.query('insert into products (store_id, name, category, barcode, unit, price, minimum) values ($1, $2, $3, $4, $5, $6, $7) returning id',
        [session.storeId, input.name, input.category, input.barcode, input.unit, input.price, input.minimum])
      return row.id
    })
    return c.json({ id }, 201)
  })
  .put('/:id', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.product)
    await c.get('db').transaction(async (tx) => {
      const id = idParam(c)
      const product = (await lockProducts(tx, session.storeId, [id])).get(id)!
      if (product.unit !== input.unit && product.stock > 0) throw new AppError(409, 'Deja el stock en cero antes de cambiar la unidad.')
      await rejectDuplicates(tx, session.storeId, input, id)
      await tx.query('update products set name = $2, category = $3, barcode = $4, unit = $5, price = $6, minimum = $7 where id = $1',
        [id, input.name, input.category, input.barcode, input.unit, input.price, input.minimum])
    })
    return c.body(null, 204)
  })
  .delete('/:id', async (c) => {
    const session = ownerOnly(c)
    await c.get('db').transaction(async (tx) => {
      const id = idParam(c)
      await lockProducts(tx, session.storeId, [id])
      // Past sales still point to it, so it is hidden instead of deleted.
      await tx.query('update products set active = false where id = $1', [id])
    })
    return c.body(null, 204)
  })
  .post('/:id/purchase', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.purchase)
    await c.get('db').transaction(async (tx) => {
      const id = idParam(c)
      const product = (await lockProducts(tx, session.storeId, [id])).get(id)!
      checkUnit(product, input.quantity)
      const cost = averageCost(product.stock, product.cost, input.quantity, input.unitCost)
      await moveStock(tx, session, product, 'purchase', input.quantity, input.supplier, input.unitCost)
      await tx.query('update products set cost = $2 where id = $1', [id, cost])
    })
    return c.body(null, 204)
  })
  .post('/:id/waste', async (c) => {
    const input = await body(c, schema.waste)
    const session = c.get('session')
    await c.get('db').transaction(async (tx) => {
      const id = idParam(c)
      const product = (await lockProducts(tx, session.storeId, [id])).get(id)!
      checkUnit(product, input.quantity)
      await moveStock(tx, session, product, 'waste', -input.quantity, input.reason)
    })
    return c.body(null, 204)
  })
  .post('/:id/count', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.count)
    await c.get('db').transaction(async (tx) => {
      const id = idParam(c)
      const product = (await lockProducts(tx, session.storeId, [id])).get(id)!
      checkUnit(product, input.counted)
      await moveStock(tx, session, product, 'count', grams(input.counted - product.stock), input.reason)
    })
    return c.body(null, 204)
  })
  .get('/:id/movements', async (c) => {
    const rows = await c.get('db').query(
      `select m.id::int, m.kind, m.quantity::float8 as quantity, m.balance::float8 as balance, m.detail, u.name as "userName", m.created_at as "createdAt"
         from stock_movements m join products p on p.id = m.product_id join users u on u.id = m.user_id
        where p.store_id = $1 and p.id = $2 order by m.id desc limit 100`, [c.get('session').storeId, idParam(c)])
    return c.json(rows)
  })
