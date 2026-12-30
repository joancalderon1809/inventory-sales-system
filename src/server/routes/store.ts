import { Hono } from 'hono'
import { randomToken, sha256 } from '../crypto'
import { AppError, body, idParam, ownerOnly, type Env } from '../http'
import * as schema from '../schemas'

export const store = new Hono<Env>()
  .get('/me', async (c) => {
    const session = c.get('session')
    const [row] = await c.get('db').query('select name from stores where id = $1', [session.storeId])
    return c.json({ id: session.userId, name: session.name, email: session.email, role: session.role, store: row.name })
  })
  .get('/members', async (c) => {
    const session = ownerOnly(c)
    return c.json(await c.get('db').query(
      'select u.id, u.name, u.email, m.role, m.active from memberships m join users u on u.id = m.user_id where m.store_id = $1 order by m.active desc, u.name', [session.storeId]))
  })
  .patch('/members/:id', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.member)
    const id = idParam(c)
    if (id === session.userId) throw new AppError(409, 'No puedes cambiar tu propio acceso.')
    const [row] = await c.get('db').query(
      'update memberships set role = coalesce($3, role), active = coalesce($4, active) where store_id = $1 and user_id = $2 returning user_id', [session.storeId, id, input.role ?? null, input.active ?? null])
    if (!row) throw new AppError(404, 'No se encontró a esa persona.')
    return c.body(null, 204)
  })
  .post('/invitations', async (c) => {
    const session = ownerOnly(c)
    const input = await body(c, schema.invite)
    const db = c.get('db')
    const [existing] = await db.query('select 1 from users where email = $1', [input.email])
    if (existing) throw new AppError(409, 'Ya existe una cuenta con ese correo.')
    const token = randomToken()
    await db.query(`insert into invitations (token_hash, store_id, email, role, expires_at) values ($1, $2, $3, $4, now() + interval '7 days')`,
      [await sha256(token), session.storeId, input.email, input.role])
    return c.json({ token }, 201)
  })
  .get('/report', async (c) => {
    const session = ownerOnly(c)
    const db = c.get('db')
    const { from, to } = schema.range.parse({ from: c.req.query('from'), to: c.req.query('to') })
    const params = [session.storeId, from, to]
    // Profit uses what was really charged, so cash rounding is included.
    const sold = `with sold as (
      select s.id, (s.created_at at time zone 'America/Lima')::date as day, s.payment, s.total, (select sum(round(i.quantity * i.cost, 4)) from sale_items i where i.sale_id = s.id) as cost
        from sales s where s.store_id = $1 and s.voided_at is null and (s.created_at at time zone 'America/Lima')::date between $2::date and $3::date)`
    const [days, products, payments, [waste], [{ count }]] = await Promise.all([
      db.query(`${sold} select d::date::text as date, coalesce(sum(total), 0)::float8 as revenue, coalesce(sum(total - cost), 0)::float8 as profit
                 from generate_series($2::date, $3::date, interval '1 day') d left join sold on day = d::date group by d order by d`, params),
      db.query(`${sold} select p.name, p.unit, sum(i.quantity)::float8 as quantity, sum(i.total)::float8 as revenue, sum(i.total - i.quantity * i.cost)::float8 as profit
                 from sold join sale_items i on i.sale_id = sold.id join products p on p.id = i.product_id group by p.id order by profit desc limit 12`, params),
      db.query(`${sold} select payment, sum(total)::float8 as total from sold group by payment order by 2 desc`, params),
      db.query(`select coalesce(sum(-m.quantity * m.unit_cost), 0)::float8 as total from stock_movements m join products p on p.id = m.product_id
                 where p.store_id = $1 and m.kind = 'waste' and (m.created_at at time zone 'America/Lima')::date between $2::date and $3::date`, params),
      db.query(`${sold} select count(*)::int as count from sold`, params),
    ])
    const sum = (key: string) => days.reduce((total, day) => total + day[key], 0)
    return c.json({ revenue: sum('revenue'), profit: sum('profit'), waste: waste.total, salesCount: count, days, products, payments })
  })
