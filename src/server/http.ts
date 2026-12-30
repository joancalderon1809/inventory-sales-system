import type { Context } from 'hono'
import { z } from 'zod'
import type { Role } from '../domain/types'
import type { Db, Queryable } from './db'

export interface Options { passwordIterations?: number }
export interface Session { userId: string; name: string; email: string; storeId: string; role: Role }
export type Env = { Variables: { db: Db; options: Options; session: Session } }
export type Ctx = Context<Env, any>

/** An expected failure, with a message the user can act on. */
export class AppError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429, message: string) {
    super(message)
  }
}

export async function body<T extends z.ZodType>(c: Ctx, schema: T): Promise<z.infer<T>> {
  const data = await c.req.json().catch(() => { throw new AppError(400, 'El contenido enviado no es JSON válido.') })
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const issue = result.error.issues[0]
  throw new AppError(400, issue.message.startsWith('Invalid') ? `Revisa el campo ${issue.path.join('.')}.` : issue.message)
}

export function ownerOnly(c: Ctx) {
  const session = c.get('session')
  if (session.role !== 'owner') throw new AppError(403, 'Solo el dueño puede hacer esto.')
  return session
}

export function idParam(c: Ctx, name = 'id') {
  const value = c.req.param(name)
  if (!z.uuid().safeParse(value).success) throw new AppError(404, 'No se encontró.')
  return value as string
}

/** Locks the open till, so it cannot close while a sale is being recorded. */
export async function openShift(tx: Queryable, storeId: string) {
  const [shift] = await tx.query<{ id: string; openingCash: number }>(
    `select id, opening_cash::float8 as "openingCash" from shifts where store_id = $1 and closed_at is null for update`, [storeId])
  if (!shift) throw new AppError(409, 'Abre la caja antes de vender.')
  return shift
}
