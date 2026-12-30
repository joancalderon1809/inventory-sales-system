import type { MovementKind, Payment, Role, Unit } from '../domain/types'

const money = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const amount = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 })
const moment = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima' })
const day = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export const soles = (value: number) => `${value < 0 ? '−' : ''}S/ ${money.format(Math.abs(value))}`
export const signed = (value: number) => (value > 0 ? `+${soles(value)}` : soles(value))
export const number = (value: number) => amount.format(value)
export const quantity = (value: number, unit: Unit) => (unit === 'kg' ? `${amount.format(value)} kg` : amount.format(value))
export const dateTime = (iso: string) => moment.format(new Date(iso))
export const shortDate = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`))

export const PAYMENT: Record<Payment, string> = { cash: 'Efectivo', yape: 'Yape', plin: 'Plin', card: 'Tarjeta' }
export const UNIT: Record<Unit, string> = { unit: 'Unidad', kg: 'Kilo' }
export const ROLE: Record<Role, string> = { owner: 'Dueño', cashier: 'Cajero' }
export const KIND: Record<MovementKind, string> = { purchase: 'Compra', sale: 'Venta', void: 'Venta anulada', waste: 'Merma', count: 'Conteo' }
