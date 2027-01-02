// @ts-check
import { sum } from './sum.js'

/** @typedef {{qty: number, price: number}} Line */
/** @typedef {{kind: string, enabled: boolean, legacy?: boolean, rate: number, base: number}} TaxRule */

/** @param {readonly {kind: string, amount: number}[]} charges */
export function chargeTotals(charges) {
  const tax = sum(
      charges.filter((c) => c.kind !== 'Levy'),
      (c) => c.amount,
    ),
    levy = sum(
      charges.filter((c) => c.kind === 'Levy'),
      (c) => c.amount,
    )
  return { tax, levy }
}

/** @param {Line} l */
const gross = (l) => l.qty * l.price
/** @param {number} amount @param {number} cursor @param {number} scale */
const portion = (amount, cursor, scale) => (scale ? Math.round(amount * (cursor / scale)) : 0)
/** @template {TaxRule} T @param {readonly Line[]} lines @param {readonly T[]} rules */
export function bill(lines, rules, buy = false, discount = 0) {
  const base = sum(lines, gross),
    merchandise = base - discount
  const charges = rules
    .filter(
      (r) =>
        r.enabled && !r.legacy && (buy ? ['Purchase', 'Both'] : ['Sale', 'Both', 'Levy']).includes(r.kind),
    )
    .map((r) => ({
      ...r,
      amount: Math.round((merchandise * Math.round(r.rate * 100) * Math.round(r.base * 100)) / 100000000),
    }))
  const { tax, levy } = chargeTotals(charges)
  return { base, discount, merchandise, charges, tax, levy, grand: merchandise + tax }
}
// Use cumulative differences so the final returned unit absorbs rounding.
/** @param {{lines: readonly Line[], bill?: {base: number}}} d @param {Line} l @param {number} amount */
export function lineShare(d, l, amount, start = 0, qty = l.qty) {
  const before = sum(d.lines.slice(0, d.lines.indexOf(l)), gross) + start * l.price
  const scale = d.bill?.base ?? sum(d.lines, gross)
  return portion(amount, before + qty * l.price, scale) - portion(amount, before, scale)
}
