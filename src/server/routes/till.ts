import { Hono } from 'hono'
import { cents } from '../../domain/money'
import type { Queryable } from '../db'
import { AppError, body, openShift, ownerOnly, type Env } from '../http'
import * as schema from '../schemas'

async function expectedCash(db: Queryable, shift: { id: string; openingCash: number }) {
  const [{ total }] = await db.query(
    `select coalesce((select sum(total) from sales where shift_id = $1 and payment = 'cash' and voided_at is null), 0)::float8
          + coalesce((select sum(amount) from cash_movements where shift_id = $1), 0)::float8 as total`, [shift.id])
  return cents(shift.openingCash + total)
}

export const till = new Hono<Env>()
  .get('/', async (c) => {
    const db = c.get('db')
    const [shift] = await db.query(
      `select s.id, s.opened_at as "openedAt", u.name as "openedBy", s.opening_cash::float8 as "openingCash"
         from shifts s join users u on u.id = s.opened_by where s.store_id = $1 and s.closed_at is null`, [c.get('session').storeId])
    if (!shift) return c.json({ shift: null })
    const [sales, movements] = await Promise.all([
      db.query(`select payment, sum(total)::float8 as total, count(*)::int as count from sales where shift_id = $1 and voided_at is null group by payment order by 2 desc`, [shift.id]),
      db.query(`select m.id, m.amount::float8 as amount, m.reason, m.created_at as "createdAt", u.name as "userName" from cash_movements m join users u on u.id = m.user_id where m.shift_id = $1 order by m.created_at desc`, [shift.id]),
    ])
    return c.json({ shift: { ...shift, sales, movements } })
  })
  .get('/history', async (c) => {
    const session = ownerOnly(c)
    return c.json(await c.get('db').query(
      `select s.id, s.opened_at as "openedAt", s.closed_at as "closedAt", u.name as "closedBy", s.expected_cash::float8 as "expectedCash", s.counted_cash::float8 as "countedCash", s.note
         from shifts s join users u on u.id = s.closed_by where s.store_id = $1 and s.closed_at is not null order by s.closed_at desc limit 60`, [session.storeId]))
  })
  .post('/open', async (c) => {
    const session = c.get('session')
    const input = await body(c, schema.open)
    const [shift] = await c.get('db').query(
      `insert into shifts (store_id, opened_by, opening_cash) values ($1, $2, $3) on conflict (store_id) where closed_at is null do nothing returning id`,
      [session.storeId, session.userId, input.openingCash])
    if (!shift) throw new AppError(409, 'La caja ya está abierta.')
    return c.json(shift, 201)
  })
  .post('/movements', async (c) => {
    const session = c.get('session')
    const input = await body(c, schema.cashMovement)
    await c.get('db').transaction(async (tx) => {
      const shift = await openShift(tx, session.storeId)
      if ((await expectedCash(tx, shift)) + input.amount < 0) throw new AppError(409, 'No hay tanto efectivo en la caja.')
      await tx.query('insert into cash_movements (shift_id, user_id, amount, reason) values ($1, $2, $3, $4)', [shift.id, session.userId, input.amount, input.reason])
    })
    return c.body(null, 201)
  })
  .post('/close', async (c) => {
    const session = c.get('session')
    const input = await body(c, schema.close)
    const result = await c.get('db').transaction(async (tx) => {
      const shift = await openShift(tx, session.storeId)
      const expected = await expectedCash(tx, shift)
      await tx.query('update shifts set closed_by = $2, closed_at = now(), expected_cash = $3, counted_cash = $4, note = $5 where id = $1',
        [shift.id, session.userId, expected, input.countedCash, input.note])
      return { expected, counted: input.countedCash, difference: cents(input.countedCash - expected) }
    })
    return c.json(result)
  })
