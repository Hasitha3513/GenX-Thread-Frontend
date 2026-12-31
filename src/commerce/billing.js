import { recognition } from '../domain/rules/handover.ts'
import { strictPurchase } from '../domain/rules/purchaseMatching.js'
// Whole-LKR demo pricing. Allocate cumulative differences so the last returned unit
// never gains or loses a rounding rupee. Freight is excluded from the merchandise base.
export const initialTaxes = () => [
  { id: 'VAT', name: 'VAT', kind: 'Both', rate: 18, base: 100, enabled: false },
  { id: 'SSCL', name: 'SSCL', kind: 'Levy', rate: 2.5, base: 50, enabled: false },
  { id: 'SVAT', name: 'SVAT', kind: 'Historical', rate: 0, base: 0, enabled: false, legacy: true },
]
export function configureTax(db, a, next) {
  const old = db.taxes.find((x) => x.id === a.id)
  if ((a.id && !old) || old?.legacy) throw Error('Historical codes are read-only.')
  const name = String(a.name || '').trim()
  const key = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!key(name) || name.length > 40 || db.taxes.some((x) => x !== old && key(x.name) === key(name)))
    throw Error('Choose a unique tax name.')
  const kind = old?.id === 'SSCL' ? 'Levy' : old?.id === 'VAT' ? 'Both' : a.kind
  const rate = Number(a.rate),
    base = Number(a.base)
  if (
    !['Sale', 'Purchase', 'Both', 'Levy'].includes(kind) ||
    ![rate, base].every(
      (v) => Number.isFinite(v) && v > 0 && v <= 100 && Math.abs(Math.round(v * 100) - v * 100) < 1e-7,
    )
  )
    throw Error('Enter percentages above 0 through 100 with up to two decimals.')
  const row = {
    id: old?.id || next('TAX'),
    name: ['VAT', 'SSCL'].includes(old?.id) ? old.id : name,
    kind,
    rate,
    base,
    enabled: a.enabled === true,
  }
  if (old) Object.assign(old, row)
  else db.taxes.push(row)
  return row.id
}
const sum = (xs, get) => xs.reduce((s, x) => s + get(x), 0)
const gross = (l) => l.qty * l.price
const portion = (amount, cursor, scale) => (scale ? Math.round(amount * (cursor / scale)) : 0)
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
  const tax = sum(
      charges.filter((c) => c.kind !== 'Levy'),
      (c) => c.amount,
    ),
    levy = sum(
      charges.filter((c) => c.kind === 'Levy'),
      (c) => c.amount,
    )
  return { base, discount, merchandise, charges, tax, levy, grand: merchandise + tax }
}
export function lineShare(d, l, amount, start = 0, qty = l.qty) {
  const before = sum(d.lines.slice(0, d.lines.indexOf(l)), gross) + start * l.price
  const scale = d.bill?.base ?? sum(d.lines, gross)
  return portion(amount, before + qty * l.price, scale) - portion(amount, before, scale)
}
export function effectiveTaxes(db, day = new Date(Date.now() + 19800000).toISOString().slice(0, 10)) {
  return db.taxes.map(
    (t) =>
      (db.ops || []).find(
        (r) =>
          r.kind === 'taxVersion' &&
          r.status === 'Approved' &&
          r.tax === t.id &&
          r.from <= day &&
          day <= r.to,
      )?.rule || t,
  )
}
export function adjustment(db, r, replacement, day) {
  const d = db.docs.find((d) => d.id === r.doc),
    l = d.lines.find((l) => l.id === r.sku)
  const skip = sum(
    db.returns.filter((x) => x.id !== r.id && x.doc === d.id && x.sku === l.id && x.status === 'Approved'),
    (x) => x.qty,
  )
  const share = (n) => lineShare(d, l, n, skip, r.qty)
  const refund = l.price * r.qty - share(d.bill?.discount || 0)
  const incoming = bill(
    replacement ? [{ price: replacement.price, qty: r.qty }] : [],
    effectiveTaxes(db, day),
  )
  const charges = [
    ...(d.bill?.charges || []).map((c) => ({ ...c, amount: -share(c.amount) })),
    ...incoming.charges,
  ]
  const tax = sum(
      charges.filter((c) => c.kind !== 'Levy'),
      (c) => c.amount,
    ),
    levy = sum(
      charges.filter((c) => c.kind === 'Levy'),
      (c) => c.amount,
    )
  const net = incoming.merchandise - refund
  return { delta: net + tax, net, tax, levy, charges, restoredPoints: share(d.redeemed || 0) }
}
export function taxRegister(db, from = '', to = '9999') {
  const rows = []
  const record = (ref, date, charges, buy = false) => {
    if (date < from || date > to) return
    for (const c of charges || [])
      if (c.amount)
        rows.push({
          ref,
          date,
          code: c.name,
          rate: c.rate,
          base: c.base,
          kind: c.kind === 'Levy' ? 'Business levy' : buy ? 'Input' : 'Output',
          amount: c.amount,
        })
  }
  for (const d of db.docs) {
    if (d.type === 'Sale') for (const item of recognition(d)) record(d.id, item.date, item.charges)
    if (d.type === 'Purchase' && d.status === 'Received' && !strictPurchase(d))
      record(d.id, d.receivedOn || d.date, d.bill?.charges, true)
  }
  for (const r of db.ops || [])
    if (r.kind === 'supplierBill' && r.approvedOn) record(r.po, r.approvedOn, r.charges, true)
  for (const r of db.ops || [])
    if (r.kind === 'rma' && r.credited && r.tax)
      record(
        r.id,
        r.credited,
        [{ name: 'Supplier credit adjustment', rate: 0, base: 0, amount: -r.tax }],
        true,
      )
  for (const r of db.returns) if (r.status === 'Approved') record(r.id, r.resolved, r.charges)
  return rows.sort((a, b) => b.date.localeCompare(a.date))
}
