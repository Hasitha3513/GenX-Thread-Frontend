import { locateManagedLot } from './warehouse.js'
import { supplierEligible } from './procurement.js'
import { strictPurchase } from '../../domain/rules/purchaseMatching.js'
import { lineShare } from '../billing.js'
import { batchBlocked } from '../../tyreProfile.js'
import { get, ensure, amount, required, records, total, date, supply, finance } from '../suite/core.js'
import { branches } from '../suite/management.js'
import { currentUnits, validateUnits } from '../suite/stock.js'
import { allocate } from '../batches.js'
import { syncCRM, recallDeficits } from '../suite/crm.js'
export const branchKey = (x) => x.branchId || 'HQ'
export const branchName = (x) => x.branchName || 'Colombo'
export function parseRows(raw, n) {
  const lines = required(raw)
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => s.split(',').map((v) => v.trim()))
  ensure(
    lines.length <= 500 && lines.every((l) => l.length === n && l.every(Boolean)),
    'Check each row and its comma-separated fields.',
  )
  return lines
}
export function containerCost(db, a) {
  const fx = Number(a.fx),
    extra = amount(a.extras, 0)
  ensure(Number.isFinite(fx) && fx > 0, 'Use a positive exchange rate.')
  const lines = parseRows(a.lines, 4).map(([sku, q, foreign, kg]) => {
    const p = get(db.products, sku),
      qty = amount(q, 1, 9999)
    const base = amount(Math.round(Number(foreign) * fx)) * qty
    ensure(!p.verify && Number(kg) > 0 && Number.isFinite(Number(kg)), 'Confirm tyre and weight.')
    return { sku, qty, foreign, base, basis: a.basis === 'Weight' ? Number(kg) : base }
  })
  let cursor = 0
  const sum = total(lines, 'basis')
  return lines.map((l) => {
    const share = Math.round((extra * (cursor + l.basis)) / sum) - Math.round((extra * cursor) / sum)
    cursor += l.basis
    return { ...l, share, value: l.base + share }
  })
}
export function matchRows(db) {
  return db.docs
    .filter((d) => d.type === 'Purchase' && ['Received', 'Partial'].includes(d.status))
    .flatMap((d) =>
      d.lines.map((l) => {
        const billed = total(
          records(db, 'supplierBill').filter((x) => x.po === d.id && x.sku === l.id),
          'matched',
        )
        return {
          id: d.id + '|' + l.id,
          po: d.id,
          party: d.party,
          sku: l.id,
          price: l.price,
          ordered: l.qty,
          received: l.received,
          billed,
          open: l.received - billed,
        }
      }),
    )
}
function branch(db, id) {
  return get(
    branches(db).map((x) => ({ id: branchKey(x), x })),
    id,
  ).x
}
function moveBranch(db, p, lot, qty, id, day, user) {
  ensure(day > db.closedThrough, 'Branch accounting period closed.')
  const next = (k) => k + '-' + ++db.sequence
  const parts = allocate(
    db,
    p,
    qty,
    'depot',
    id,
    day,
    next,
    qty < 0 ? { batchId: lot.id } : { cost: lot.cost, code: id + '-' + db.sequence },
  )
  p.depot += qty
  db.moves.unshift({
    id: next('MV'),
    date: day,
    sku: p.id,
    label: p.name,
    qty,
    transferValue: Math.abs(qty) * lot.cost,
    place: 'depot',
    reason: 'Branch transfer',
    ref: id,
    parts,
    balance: p.shop + p.depot,
    user,
  })
  if (db.branchId) db.revision++
  return parts[0].batch
}
export const sourcingActions = {
  'Close short PO': [
    [],
    ({ db, a, day }) => {
      const po = get(db.docs, a.id)
      ensure(
        po.type === 'Purchase' &&
          po.status === 'Partial' &&
          !po.bill.tax &&
          !records(db, 'supplierBill').some((b) => b.po === po.id && b.variance),
        'Resolve tax or bill discrepancies first.',
      )
      po.shortReason = required(a.note)
      po.orderedLines = structuredClone(po.lines)
      po.lines = po.lines.filter((l) => l.received).map((l) => ({ ...l, qty: l.received }))
      po.status = 'Received'
      po.receivedOn = day
      po.total = total(po.lines, (l) => l.price * l.qty)
      po.bill = { ...po.bill, base: po.total, merchandise: po.total, grand: po.total }
      return po
    },
  ],
  'Record bid': [
    supply,
    ({ db, a, add, day }) => {
      const sku = get(db.products, a.sku).id,
        qty = amount(a.qty),
        minimum = amount(a.minimum),
        price = amount(a.price),
        freight = amount(a.freight, 0)
      ensure(qty >= minimum, 'Quantity below supplier minimum.')
      return add(
        'bid',
        {
          sku,
          qty,
          minimum,
          price,
          freight,
          landed: qty * price + freight,
          terms: amount(a.terms, 0),
          arrival: date(a.arrival, day),
          expiry: date(a.expiry, day),
          supplier: get(db.suppliers, a.supplier).id,
        },
        'BID',
      )
    },
  ],
  'Award bid': [
    supply,
    ({ find, rows, execute, a, day }) => {
      const x = find('bid')
      ensure(!x.po && x.expiry >= day, 'Bid expired or already awarded.')
      if (
        rows('bid').some((y) => y.sku === x.sku && y.qty === x.qty && y.expiry >= day && y.landed < x.landed)
      )
        x.reason = required(a.reason)
      x.po = execute({
        type: 'Purchase',
        party: x.supplier,
        expiry: x.arrival,
        lines: [{ id: x.sku, qty: x.qty, price: x.price }],
        note: [
          x.id,
          'Valid through ' + x.expiry,
          'Freight ' + x.freight,
          'Terms ' + x.terms + ' days',
          x.reason,
        ]
          .filter(Boolean)
          .join(' · '),
      })
      return x
    },
  ],
  'Match supplier bill': [
    finance,
    ({ db, a, rows, add }) => {
      const l = get(matchRows(db), a.line),
        bill = required(a.bill).toUpperCase(),
        qty = amount(a.qty),
        price = amount(a.price)
      ensure(
        !rows('supplierBill').some((x) => x.party === l.party && x.bill === bill && x.sku === l.sku),
        'Duplicate supplier bill line.',
      )
      ensure(!rows('serviceInvoice').some(x => x.party === l.party && x.reference === bill && x.status !== 'Rejected'), 'Reference belongs to a service invoice.')
      ensure(!rows('supplierBill').some(x => x.party === l.party && x.bill === bill && x.approvedOn), 'Supplier invoice reference already approved.')
      const po = get(db.docs, l.po)
      if (strictPurchase(po)) {
        ensure(
          !rows('supplierBill').some((x) => x.party === l.party && x.bill === bill && (x.po !== l.po || x.approvedOn)),
          'Duplicate or already approved supplier invoice reference.',
        )
      }
      const matched = price === l.price ? Math.min(l.open, qty) : 0
      return add(
        'supplierBill',
        { party: l.party, po: l.po, sku: l.sku, bill, price, qty, matched, variance: qty - matched },
        'BILL',
      )
    },
  ],
  'Correct supplier bill': [
    finance,
    ({ db, a, find, day, u }) => {
      const b = find('supplierBill'),
        l = get(matchRows(db), b.po + '|' + b.sku)
      ensure(!b.approvedOn && b.variance && amount(a.price) === l.price, 'Confirm the original PO price.')
      const qty = amount(a.qty, 1, l.open + b.matched)
      ;(b.corrections ??= []).push({ day, user: u.id, price: b.price, qty: b.qty, note: required(a.note) })
      return Object.assign(b, { qty, price: l.price, matched: qty, variance: 0 })
    },
  ],
  'Recheck bill': [
    finance,
    ({ db, find, u, day }) => {
      const b = find('supplierBill'),
        l = get(matchRows(db), b.po + '|' + b.sku)
      ensure(!b.approvedOn && b.price === l.price && l.open && b.variance, 'Resolve price or receive the missing goods first.')
      ;(b.corrections ??= []).push({ day, user: u.id, price: b.price, qty: b.qty, note: 'Receipt recheck' })
      b.matched += Math.min(l.open, b.variance)
      b.variance = b.qty - b.matched
      return b
    },
  ],
  'Approve supplier invoice': [
    finance,
    ({ db, rows, find, day, u, a }) => {
      const selected = find('supplierBill')
      const po = get(db.docs, selected.po)
      ensure(strictPurchase(po), 'This purchase uses the existing full-receipt invoice policy.')
      const group = rows('supplierBill').filter((x) => x.party === selected.party && x.bill === selected.bill)
      ensure(
        group.length && group.every((x) => x.po === po.id && !x.approvedOn),
        'Invoice already approved or involves a different order.',
      )
      ensure(group.every((x) => x.user !== u.id && !(x.corrections || []).some((c) => c.user === u.id)), 'Independent supplier invoice review required.')
      ensure(group.every((x) => !x.variance && x.qty === x.matched), 'Resolve all unmatched invoice quantities or disputed prices first.')
      const note = required(a.note)
      let recognized = 0
      for (const row of group) {
        const line = get(po.lines, row.sku)
        const previous = total(rows('supplierBill').filter((x) => x.po === po.id && x.sku === row.sku && x.approvedOn), 'qty')
        ensure(row.price === line.price && previous + row.qty <= line.received, 'Receipt quantity or price changed.')
        const charges = (po.bill?.charges || []).map((c) => ({ ...c, amount: lineShare(po, line, c.amount, previous, row.qty) }))
        const base = row.qty * row.price
        const tax = total(charges, 'amount')
        Object.assign(row, { approvedOn: day, approvedBy: u.id, note, base, tax, charges, total: base + tax })
        recognized += row.total
      }
      po.matchedTotal = (po.matchedTotal || 0) + recognized
      // A receipt can be fully paid even while the unreceived order remains open.
      if (po.matchedTotal > po.paid) delete po.settled
      return selected
    },
  ],
  'Receive container': [
    supply,
    ({ a, db, add, rows, move, cash, day }) => {
      ensure(supplierEligible(db, a.supplier, day), 'Supplier approval is suspended or expired.')
      const code = required(a.code),
        lines = containerCost(db, a)
      ensure(!rows('container').some((c) => c.code === code), 'Container already received.')
      const x = add(
        'container',
        {
          code,
          lines,
          fx: a.fx,
          currency: required(a.currency),
          supplier: get(db.suppliers, a.supplier).id,
          value: total(lines, 'value'),
        },
        'SEA',
      )
      lines.forEach((l, i) => {
        const p = get(db.products, l.sku),
          cost = Math.floor(l.value / l.qty),
          extra = l.value % l.qty
        p.cost = Math.round(l.value / l.qty)
        for (const [qty, v] of [
          [l.qty - extra, cost],
          [extra, cost + 1],
        ])
          if (qty)
            move(p, qty, 'Container receipt', x.id, 'depot', {
              code: code + '-' + (i + 1) + '-' + v,
              cost: v,
            })
      })
      cash(-x.value, 'Import', x.id, 'Bank transfer', code)
      return x
    },
  ],
  'Locate lot': [
    supply,
    ({ db, a, u }) => {
      const lot = get(db.batches, a.id)
      ensure(
        lot.depot + lot.shop > 0 ||
          db.docs.some(
            (d) =>
              d.delivery === 'Delivery' &&
              ['Placed', 'Confirmed', 'Ready'].includes(d.status) &&
              d.lines.some((l) => l.parts?.some((p) => p.batch === lot.id)),
          ),
        'No units to locate.',
      )
      return locateManagedLot(db,lot,required(a.bin).toUpperCase(),u,'')
    },
  ],
  'Verify pick': [
    supply,
    ({ db, a, add }) => {
      const lot = get(db.batches, a.id)
      ensure(
        lot.bin === required(a.bin).toUpperCase() &&
          lot.depot &&
          db.batches.find((b) => b.sku === lot.sku && b.depot && !batchBlocked(b))?.id === lot.id,
        'Scan the FIFO warehouse bin.',
      )
      const tags = currentUnits(db, lot.id)
      if (tags.length || a.serial)
        ensure(
          tags.some((t) => t.serial === a.serial?.trim().toUpperCase()),
          'Wrong serial for this lot.',
        )
      return add('pick', { lot: lot.id, bin: lot.bin, serial: a.serial || '' }, 'PICK')
    },
  ],
  'Dispatch transfer': [
    [],
    ({ db, a, day, u, add }) => {
      ensure(!db.branchId && a.source !== a.destination, 'Select two different branches from head office.')
      const from = branch(db, a.source),
        dest = branch(db, a.destination),
        lot = get(from.batches, a.lot),
        p = get(from.products, lot.sku)
      get(dest.products, p.id)
      const shortage = recallDeficits(from, day)
      const qty = amount(a.qty, 1, lot.depot),
        tags = currentUnits(from, lot.id).slice(0, qty)
      const x = add(
        'transfer',
        {
          source: a.source,
          destination: a.destination,
          sku: p.id,
          cost: lot.cost,
          lot: lot.id,
          qty,
          received: 0,
          serials: tags.map((t) => t.serial),
          status: 'In transit',
        },
        'TR',
      )
      moveBranch(from, p, lot, -qty, x.id, day, u.id)
      for (const tag of tags) tag.status = 'In transit'
      validateUnits(from)
      syncCRM(from, day, shortage)
      return x
    },
  ],
  'Receive transfer': [
    [],
    ({ db, a, find, day, u }) => {
      const x = find('transfer'),
        from = branch(db, x.source),
        to = branch(db, x.destination),
        p = get(to.products, x.sku)
      ensure(!db.branchId && x.received < x.qty, 'Transfer closed.')
      ensure(
        !batchBlocked(get(from.batches, x.lot)),
        'Recall hold at origin. Keep these units in transit until reviewed.',
      )
      const qty = amount(a.qty, 1, x.qty - x.received)
      const batch = moveBranch(to, p, x, qty, x.id, day, u.id)
      const { dot, origin } = get(from.batches, x.lot)
      Object.assign(get(to.batches, batch), { dot, origin })
      for (const serial of x.serials.slice(x.received, x.received + qty)) {
        const old = records(from, 'unit').find((t) => t.serial === serial && t.status === 'In transit')
        const existing = records(to, 'unit').find((t) => t.serial === serial)
        ensure(old && (!existing || existing.status === 'Transferred'), 'Serial conflict at destination.')
        const tag = {
          ...old,
          id: existing?.id || 'TY-' + ++to.sequence,
          batch,
          status: 'In stock',
          date: day,
          user: u.id,
        }
        if (existing) Object.assign(existing, tag)
        else to.ops.unshift(tag)
        old.status = 'Transferred'
      }
      x.received += qty
      x.status = x.received === x.qty ? 'Received' : 'Short receipt'
      ;(x.receipts ??= []).push({
        day,
        qty,
        batch,
        user: u.id,
        note: x.received < x.qty ? required(a.note) : a.note,
      })
      validateUnits(to)
      return x
    },
  ],
}
