import { expect, it } from 'vitest'
import { averageCost, cashTotal, cents, grams, lineTotal } from '../src/domain/money'

it('redondea a céntimos sin perder medio céntimo', () => {
  expect(cents(1.005)).toBe(1.01)
  expect(lineTotal(4.5, 0.335)).toBe(1.51)
  expect(grams(0.1 + 0.2)).toBe(0.3)
})

it('en efectivo redondea a favor del cliente', () => {
  expect(cashTotal(12.38)).toBe(12.3)
  expect(cashTotal(12.3)).toBe(12.3)
  expect(cashTotal(0.7)).toBe(0.7)
})

it('promedia el costo según las unidades que ya había', () => {
  expect(averageCost(10, 2, 30, 4)).toBe(3.5)
  expect(averageCost(0, 9, 5, 4)).toBe(4)
})
