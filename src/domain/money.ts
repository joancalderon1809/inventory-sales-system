/** Rounds to cents. The epsilon fixes values such as 1.005, stored slightly below their real value. */
export const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export const lineTotal = (price: number, quantity: number) => cents(price * quantity)

/** Quantities keep grams, so adding 0.1 kg and 0.2 kg gives exactly 0.3 kg. */
export const grams = (quantity: number) => Math.round(quantity * 1000) / 1000

/** New average cost after a purchase, weighted by the units already in stock. */
export function averageCost(stock: number, cost: number, quantity: number, unitCost: number) {
  return (stock * cost + quantity * unitCost) / (stock + quantity)
}

/** Peru stopped using 1 and 5 cent coins: cash totals round down to 10 cents, in the customer's favour. */
export const cashTotal = (total: number) => Math.floor(cents(total) * 10 + 1e-6) / 10
