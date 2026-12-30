export const ROLES = ['owner', 'cashier'] as const
export type Role = (typeof ROLES)[number]
export const PAYMENTS = ['cash', 'yape', 'plin', 'card'] as const
export type Payment = (typeof PAYMENTS)[number]
export const UNITS = ['unit', 'kg'] as const
export type Unit = (typeof UNITS)[number]
export type MovementKind = 'purchase' | 'sale' | 'void' | 'waste' | 'count'

export interface Product {
  id: string
  name: string
  category: string
  barcode: string | null
  unit: Unit
  price: number
  /** Only the owner receives it. */
  cost: number | null
  stock: number
  minimum: number
}
export interface Shift { id: string; openedAt: string; openedBy: string; openingCash: number; sales: { payment: Payment; total: number; count: number }[]; movements: { id: string; amount: number; reason: string; createdAt: string; userName: string }[] }
export interface ClosedShift { id: string; openedAt: string; closedAt: string; closedBy: string; expectedCash: number; countedCash: number; note: string }
export interface Sale { id: string; number: number; createdAt: string; userName: string; payment: Payment; total: number; voidedAt: string | null; voidReason: string | null; items: { name: string; quantity: number; price: number; total: number }[] }
export interface Movement { id: number; kind: MovementKind; quantity: number; balance: number; detail: string; userName: string; createdAt: string }
export interface Report {
  revenue: number; profit: number; waste: number; salesCount: number
  days: { date: string; revenue: number; profit: number }[]
  products: { name: string; unit: Unit; quantity: number; revenue: number; profit: number }[]
  payments: { payment: Payment; total: number }[]
}
export interface Member { id: string; name: string; email: string; role: Role; active: boolean }
