import { z } from 'zod'
import { isDate } from '../domain/dates'
import { PAYMENTS, ROLES, UNITS } from '../domain/types'

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Escribe ${label}.`).max(max, `${label[0].toUpperCase()}${label.slice(1)}: máximo ${max} caracteres.`)
const money = z.number('Escribe un monto.').min(0, 'El monto no puede ser negativo.').max(9_999_999, 'El monto es demasiado grande.')
const quantity = z.number('Escribe una cantidad.').positive('La cantidad debe ser mayor que cero.').max(999_999, 'La cantidad es demasiado grande.')

export const email = z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.')).pipe(z.string().max(200))
const password = z.string().min(10, 'La contraseña necesita al menos 10 caracteres.').max(200, 'La contraseña es demasiado larga.')
export const register = z.object({ name: text('tu nombre', 80), email, password, store: text('el nombre del negocio', 80) })
export const login = z.object({ email, password: z.string().max(200) })
export const invite = z.object({ email, role: z.enum(ROLES) })
export const acceptInvite = z.object({ token: z.string().max(100), name: text('tu nombre', 80), password })
export const member = z.object({ role: z.enum(ROLES), active: z.boolean() }).partial()

export const product = z.object({
  name: text('el nombre', 120),
  category: text('la categoría', 60),
  barcode: z.string().trim().max(40).nullable().transform((value) => value || null),
  unit: z.enum(UNITS),
  price: money,
  minimum: money,
})
export const purchase = z.object({ quantity, unitCost: money, supplier: z.string().trim().max(120).default('') })
export const waste = z.object({ quantity, reason: text('el motivo', 160) })
export const count = z.object({ counted: money, reason: z.string().trim().max(160).default('') })

export const sale = z.object({
  requestId: z.uuid(),
  payment: z.enum(PAYMENTS),
  items: z.array(z.object({ productId: z.uuid(), quantity })).min(1, 'Agrega al menos un producto.').max(200),
})
export const voidSale = z.object({ reason: text('el motivo', 160) })
export const open = z.object({ openingCash: money })
export const close = z.object({ countedCash: money, note: z.string().trim().max(300).default('') })
export const cashMovement = z.object({ amount: z.number('Escribe un monto.').min(-9_999_999).max(9_999_999).refine((value) => value !== 0, 'El monto debe ser distinto de cero.'), reason: text('el motivo', 160) })
export const range = z.object({ from: z.string().refine(isDate, 'Fecha no válida.'), to: z.string().refine(isDate, 'Fecha no válida.') })
