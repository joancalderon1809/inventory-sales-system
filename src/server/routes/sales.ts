import { Hono } from 'hono'
import { cashTotal, cents, grams, lineTotal } from '../../domain/money'
import { AppError, body, idParam, openShift, ownerOnly, type Env } from '../http'
import * as schema from '../schemas'
import { lockProducts, moveStock } from './products'

export const sales = new Hono<Env>()
  .get('/', async (c) => {
    const { from, to } = schema.range.parse({ from: c.req.query('from'), to: c.req.query('to') })
    const rows = await c.get('db').query(
      `select s.id, s.number, s.created_at as "createdAt", u.name as "userName", s.payment, s.total::float8 as total,
              s.voided_at as "voidedAt", s.void_reason as "voidReason",
              (select json_agg(json_build_object('name', i.name, 'quantity', i.quantity, 'price', i.price, 'total', i.total) order by i.name)
                 from sale_items i where i.sale_id = s.id) as items
         from sales s join users u on u.id = s.user_id
        where s.store_id = $1 and (s.created_at at time zone 'America/Lima')::date between $2 and $3
        order by s.number desc limit 500`, [c.get('session').storeId, from, to])
    return c.json(rows)
  })
  .post('/', async (c) => {
    const session = c.get('session')
    const input = await body(c, schema.sale)
    const quantities = new Map<string, number>()
    for (const item of input.items) quantities.set(item.productId, grams((quantities.get(item.productId) ?? 0) + item.quantity))

    const result = await c.get('db').transaction(async (tx) => {
      const shift = await openShift(tx, session.storeId)
      const [repeated] = await tx.query('select number, total::float8 as total from sales where store_id = $1 and request_id = $2', [session.storeId, input.requestId])
      if (repeated) return repeated

      const products = await lockProducts(tx, session.storeId, [...quantities.keys()])
      const lines = [...quantities].map(([id, quantity]) => {
        const product = products.get(id)!
        if (product.unit === 'unit' && !Number.isInteger(quantity)) throw new AppError(400, `${product.name} se vende por unidades enteras.`)
        return { product, quantity, total: lineTotal(product.price, quantity) }
      })
      // Prices come from the database: the browser only says what was sold.
      const sum = cents(lines.reduce((total, line) => total + line.total, 0))
      const total = input.payment === 'cash' ? cashTotal(sum) : sum
      const [{ number }] = await tx.query('update stores set next_sale_number = next_sale_number + 1 where id = $1 returning next_sale_number - 1 as number', [session.storeId])
      const [sale] = await tx.query('insert into sales (store_id, shift_id, user_id, number, payment, total, request_id) values ($1, $2, $3, $4, $5, $6, $7) returning id',
        [session.storeId, shift.id, session.userId, number, input.payment, total, input.requestId])
      for (const { product, quantity, total: line } of lines) {
        await tx.query('insert into sale_items (sale_id, product_id, name, quantity, price, cost, total) values ($1, $2, $3, $4, $5, $6, $7)',
          [sale.id, product.id, product.name, quantity, product.price, product.cost, line])
        await moveStock(tx, session, product, 'sale', -quantity, `Venta ${number}`)
      }
      return { number, total }
    })
    return c.json(result, 201)
  })
  .post('/:id/void', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.voidSale)
    await c.get('db').transaction(async (tx) => {
      const shift = await openShift(tx, session.storeId)
      const [sale] = await tx.query('select id, number, shift_id, voided_at from sales where id = $1 and store_id = $2 for update', [idParam(c), session.storeId])
      if (!sale) throw new AppError(404, 'No se encontró la venta.')
      if (sale.voided_at) throw new AppError(409, 'Esta venta ya está anulada.')
      if (sale.shift_id !== shift.id) throw new AppError(409, 'Esta venta es de una caja ya cerrada y no se puede anular.')
      await tx.query('update sales set voided_at = now(), voided_by = $2, void_reason = $3 where id = $1', [sale.id, session.userId, input.reason])
      const items = await tx.query('select product_id, quantity::float8 as quantity from sale_items where sale_id = $1', [sale.id])
      const products = new Map((await tx.query<any>(
        `select id, name, unit, stock::float8 as stock, cost::float8 as cost from products where id = any($1) order by id for update`, [items.map((i) => i.product_id)])).map((p) => [p.id, p]))
      for (const item of items) await moveStock(tx, session, products.get(item.product_id), 'void', item.quantity, `Venta ${sale.number} anulada`)
    })
    return c.body(null, 204)
  })
