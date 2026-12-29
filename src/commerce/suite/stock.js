import { records, total, ensure, get, amount, required, date, choice, supply, review, days } from './core.js'
import { returnOptions, putBack } from './returnUnits.js'
import { addDays } from '../orders.js'
export function dotDate(dot) {
  ensure(/^(0[1-9]|[1-4]\d|5[0-3])\d\d$/.test(dot), 'Use a four-digit DOT week and year, e.g. 1225.')
  const year = '20' + dot.slice(2),
    jan = year + '-01-04'
  const first = addDays(jan, -((new Date(jan).getUTCDay() + 6) % 7))
  const start = addDays(first, 7 * (Number(dot.slice(0, 2)) - 1))
  ensure(addDays(start, 3).startsWith(year), 'Invalid week for this year.')
  return start
}
export function landed(a) {
  const qty = amount(a.qty, 1, 9999)
  const base = +a.foreign * +a.fx
  ensure(Number.isFinite(base) && a.foreign > 0 && a.fx > 0, 'Check supplier price and exchange rate.')
  const extras = amount(a.freight, 0) + amount(a.duty, 0) + amount(a.clearing, 0)
  const cost = amount(Math.round(base + extras / qty))
  return { cost, qty, value: qty * cost, extras, rounding: qty * cost - Math.round(base * qty + extras) }
}
export function photo(v) {
  if (!v) return ''
  ensure(
    /^data:image\/(png|jpeg|webp);base64,/.test(v) && v.length < 300000,
    'Use a PNG, JPEG or WebP under 200 KB.',
  )
  return v
}
export const currentUnits = (db, b) =>
  records(db, 'unit').filter((x) => x.batch === b && x.status === 'In stock')
export function issueUnits(db, d, requested = []) {
  const preferred = new Set(requested.flatMap((l) => l.scanned || []))
  for (const l of d.lines)
    for (const part of l.parts || []) {
      const units = currentUnits(db, part.batch)
        .reverse()
        .sort((a, b) => Number(preferred.has(b.serial)) - Number(preferred.has(a.serial)))
        .slice(0, part.qty)
      ;(l.issueSlots ??= []).push(...Array.from({ length: part.qty }, (_, i) => units[i]?.serial ?? null))
      for (const unit of units) {
        preferred.delete(unit.serial)
        Object.assign(unit, {
          invoice: d.id,
          party: d.party,
          sold: d.date,
          status: 'Issued',
          until: addDays(d.date, unit.warranty),
        })
        ;(l.serials ??= []).push(unit.serial)
      }
    }
  ensure(!preferred.size, 'The scanned serial is unavailable in the FIFO batch. Check the stock location.')
}
export function validateUnits(db) {
  const counts = new Map()
  for (const x of records(db, 'unit'))
    if (x.status === 'In stock') counts.set(x.batch, (counts.get(x.batch) || 0) + 1)
  for (const [batch, count] of counts) {
    const b = get(db.batches, batch)
    ensure(count <= b.shop + b.depot, 'Retire the affected serial first, then retry the adjustment.')
  }
}
export const inventoryActions = {
  'Inspect return': [
    supply,
    ({ a, u, db, day, move, rows }) => {
      const r = get(db.returns, a.id)
      const inspection = r.inspection
      ensure(
        r.status === 'Approved' && !r.restock && inspection?.status === 'Quarantined',
        'Select a return that is still in quarantine.',
      )
      ensure(day >= inspection.received, 'Inspection cannot precede receipt.')
      const status = choice(a.outcome, ['Released', 'Supplier dispatch', 'Scrapped'])
      const note = required(a.note)
      if (status === 'Supplier dispatch') {
        inspection.supplier = get(db.suppliers, a.supplier).id
        inspection.dispatch = required(a.dispatch)
      }
      for (const serial of r.serials) {
        const unit = rows('unit').find((x) => x.serial === serial)
        ensure(
          unit?.status === 'Quarantined' && unit.invoice === r.doc && unit.sku === r.sku,
          'The held serial no longer matches this return.',
        )
        if (status === 'Released') putBack(unit)
        else unit.status = status
      }
      if (status === 'Released') {
        const place = choice(a.place, ['shop', 'depot'])
        move(get(db.products, r.sku), r.qty, 'Inspection released', r.id, place, {
          restore: r.returnParts,
          cost: r.returnCost / r.qty,
        })
        inspection.place = place
        r.restock = true
        r.restockedOn = day
      }
      Object.assign(inspection, { status, note, reviewedBy: u.id, day })
      return r
    },
  ],
  'Register serial': [
    supply,
    ({ a, db, day, add, rows }) => {
      const b = get(db.batches, a.batch),
        serial = required(a.serial).toUpperCase(),
        made = dotDate(a.dot)
      ensure(!b.dot || b.dot === a.dot, 'Serial DOT must match the batch manufacture week.')
      ensure(made <= day, 'Manufacture week is in the future.')
      ensure(
        !db.products.some((p) => [p.id, p.barcode, p.code].some((code) => code?.toUpperCase() === serial)),
        'Serial is already a product code.',
      )
      ensure(
        !rows('unit').some((x) => x.serial === serial) && /^[A-Z0-9-]{2,45}$/.test(serial),
        'Use a distinct serial with letters, digits or hyphens.',
      )
      const values = {
        batch: b.id,
        sku: b.sku,
        serial,
        dot: a.dot,
        made,
        warranty: amount(a.warranty, 0, 3650),
      }
      if (a.invoice) {
        const d = get(db.docs, a.invoice),
          l = get(d.lines, b.sku)
        ensure(
          d.type === 'Sale' && d.status === 'Completed' && made <= d.date,
          'Check invoice and manufacture date.',
        )
        const { parts, tags, loose } = returnOptions(db, d.id, l.id)
        const slots = total(
          parts.filter((p) => p.batch === b.id),
          'qty',
        )
        ensure(
          loose > 0 && slots > tags.filter((x) => x.batch === b.id).length,
          'No free units on that invoice and lot.',
        )
        ;(l.serials ??= []).push(serial)
        return add(
          'unit',
          {
            ...values,
            status: 'Issued',
            party: d.party,
            invoice: d.id,
            sold: d.date,
            until: addDays(d.date, values.warranty),
          },
          'TY',
        )
      }
      ensure(currentUnits(db, b.id).length < b.shop + b.depot, 'All units in this lot already have serials.')
      return add('unit', { ...values, status: 'In stock' }, 'TY')
    },
  ],
  'Retire tag': [
    supply,
    ({ find, a }) => {
      const unit = find('unit')
      ensure(unit.status === 'In stock')
      return Object.assign(unit, { status: 'Retired', note: required(a.note) })
    },
  ],
  'Submit count': [
    supply,
    ({ a, db, add, rows }) => {
      const p = get(db.products, a.sku),
        place = choice(a.place, ['shop', 'depot'])
      ensure(
        !p.verify &&
          !rows('count').some((x) => x.sku === p.id && x.place === place && x.status === 'Pending'),
        'Confirm the tyre or review the previous count.',
      )
      const count = amount(a.count, 0, 100000)
      return add(
        'count',
        {
          sku: p.id,
          place,
          expected: p[place],
          count,
          note: required(a.note),
          status: count === p[place] ? 'Matched' : 'Pending',
        },
        'COUNT',
      )
    },
  ],
  'Review count': [
    [],
    ({ find, a, u, day, db, move }) => {
      const r = review(find('count'), u, day, a.approve ? 'Approved' : 'Rejected')
      if (a.approve) {
        const p = get(db.products, r.sku)
        ensure(p[r.place] === r.expected, 'Stock changed. Reject and recount.')
        move(p, r.count - r.expected, 'Stocktake ' + r.id, 'Adjustment', r.place)
      }
      return r
    },
  ],
  'Receive import': [
    supply,
    ({ db, a, add, day, move, cash }) => {
      const p = get(db.products, a.sku),
        supplier = get(db.suppliers, a.supplier),
        calc = landed(a)
      ensure(!p.verify)
      const row = add(
        'import',
        {
          ...calc,
          sku: p.id,
          supplier: supplier.id,
          code: required(a.code),
          currency: required(a.currency),
          foreign: +a.foreign,
          fx: +a.fx,
          freight: +a.freight,
          duty: +a.duty,
          clearing: +a.clearing,
        },
        'IMP',
      )
      p.cost = calc.cost
      move(p, calc.qty, 'Import received', row.id, 'depot', { code: row.code, cost: calc.cost })
      cash(-calc.value, 'Import', row.id, 'Bank transfer', supplier.name)
      return row
    },
  ],
  'Open claim': [
    ['Sales', 'Inventory', 'Customer'],
    ({ a, find, rows, add, day, db, u }) => {
      const unit = find('unit', a.unit)
      ensure(u.role !== 'Customer' || unit.party === u.id)
      ensure(
        unit.status === 'Issued' &&
          get(db.docs, unit.invoice).status === 'Completed' &&
          unit.until >= day &&
          unit.warranty > 0,
        'Select a delivered tyre within warranty.',
      )
      ensure(
        !rows('claim').some((x) => x.unit === unit.id && x.status !== 'Declined'),
        'Claim already registered.',
      )
      return add(
        'claim',
        {
          unit: unit.id,
          party: unit.party,
          invoice: unit.invoice,
          note: required(a.note),
          photo: photo(a.photo),
          status: 'Submitted',
        },
        'CLM',
      )
    },
  ],
  'Inspect claim': [
    supply,
    ({ find, a }) => {
      const r = find('claim')
      ensure(r.status === 'Submitted')
      return Object.assign(r, { inspection: required(a.note), status: 'Inspected' })
    },
  ],
  'Claim decision': [
    [],
    ({ find, a, db, day, move, rows }) => {
      const r = find('claim'),
        x = find('unit', r.unit)
      ensure(r.status === 'Inspected')
      if (a.approve) {
        ensure(
          x.status === 'Issued' &&
            x.invoice === r.invoice &&
            !rows('fit').some((f) => f.unit === x.id && !f.removed),
          'Check ownership and remove the tyre first.',
        )
        const p = get(db.products, x.sku),
          replacement = find('unit', a.replacement),
          lot = get(db.batches, replacement.batch)
        ensure(
          replacement.sku === p.id && replacement.status === 'In stock',
          'Select an in-stock replacement with the same SKU.',
        )
        move(p, -1, 'Warranty ' + r.id, 'Adjustment', lot.shop ? 'shop' : 'depot', { batchId: lot.id })
        x.status = 'Replaced'
        Object.assign(replacement, {
          invoice: x.invoice,
          party: x.party,
          sold: day,
          status: 'Issued',
          until: x.until,
        })
        r.replacement = replacement.serial
      }
      return Object.assign(r, {
        status: a.approve ? 'Supplier pending' : 'Declined',
        decision: required(a.note),
      })
    },
  ],
  'Close supplier claim': [
    supply,
    ({ a, find, cash }) => {
      const r = find('claim')
      ensure(r.status === 'Supplier pending')
      r.recovered = amount(a.amount, 0, r.award?.covered ?? 1e10)
      r.reference = required(a.note)
      cash(r.recovered, 'Other income', r.id, 'Bank transfer', 'Warranty reimbursement')
      r.status = 'Closed'
      return r
    },
  ],
}
