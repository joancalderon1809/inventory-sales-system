import { Hono } from 'hono'
import { ZodError } from 'zod'
import type { Db } from './db'
import { AppError, type Env, type Options } from './http'
import { auth, requireSession } from './routes/auth'
import { products } from './routes/products'
import { sales } from './routes/sales'
import { store } from './routes/store'
import { till } from './routes/till'

/** The whole API. It only needs a database, so it runs in Node, in tests and in the browser. */
export function createApp(db: Db, options: Options = {}) {
  const app = new Hono<Env>().basePath('/api')
  app.use(async (c, next) => {
    c.set('db', db)
    c.set('options', options)
    await next()
  })
  app.get('/health', async (c) => {
    await db.query('select 1')
    return c.json({ status: 'ok' })
  })
  app.route('/auth', auth)
  app.use(requireSession)
  app.route('/products', products)
  app.route('/sales', sales)
  app.route('/till', till)
  app.route('/', store)

  app.notFound((c) => c.json({ error: 'No se encontró.' }, 404))
  app.onError((error, c) => {
    if (error instanceof AppError) return c.json({ error: error.message }, error.status)
    if (error instanceof ZodError) return c.json({ error: 'Revisa las fechas.' }, 400)
    console.error(error)
    return c.json({ error: 'Algo falló de nuestro lado. Vuelve a intentar.' }, 500)
  })
  return app
}
