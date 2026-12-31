import { giftPayment, heldBy } from '../../domain/operations/commerce.ts'
import { strictPurchase, purchasePayable, purchaseLiability } from '../../domain/rules/purchaseMatching.js'
import { priceFor } from './crm.js'
import { records, total, ensure, get, amount, required, date, finance, selling, review } from './core.js'
export const drawer = (db, id) => records(db, 'shift').find((x) => x.user === id && x.status === 'Open')
export const expectedCash = (db, shift) =>
  shift.float +
  total(
    db.cash.filter((c) => c.shift === shift.id && c.method === 'Cash'),
    'amount',
  )
export const bankRows = (db) =>
  db.cash.filter((c) => ['Bank transfer', 'Cheque', 'Card demo'].includes(c.method))
export const unmatched = (db) =>
  bankRows(db).filter(
    (c) =>
      !records(db, 'bank').some((b) => b.tx === c.id) &&
      !records(db, 'bankGroup').some((g) => g.book.includes(c.id)),
  )
export const collections = (db) =>
  db.cash.filter(
    (c) => c.category === 'Sales' && c.method === 'Cash' && c.note?.startsWith('Collected on delivery'),
  )
export const handed = (db, id) =>
  total(
    records(db, 'handover').filter((x) => x.tx === id),
    'amount',
  )
export const received = (db) => db.docs.filter((d) => d.type === 'Purchase' && d.status === 'Received')
export function supplierLedger(db, party) {
  const orders = db.docs.filter((d) => d.party === party && purchasePayable(d))
  const refs = new Set(orders.map((d) => d.id))
  let balance = 0
  return [
    ...orders.flatMap((d) => strictPurchase(d)
      ? records(db, 'supplierBill').filter((r) => r.po === d.id && r.approvedOn).map((r) => ({
          date: r.approvedOn, id: r.id, ref: d.id, label: 'Approved invoice · ' + r.bill, amount: r.total,
        }))
      : [{ date: d.receivedOn || d.date, id: d.id, ref: d.id, label: 'Goods received', amount: d.total }]),
    ...db.cash
      .filter((c) => refs.has(c.ref) && c.category === 'Procurement')
      .map((c) => ({ ...c, label: c.method })),
    ...records(db, 'serviceInvoice').filter(x=>x.party===party&&x.status==='Approved').map(x=>({...x,date:x.reviewed,ref:x.id,label:'Service invoice · '+x.reference})),
    ...records(db, 'servicePayment').filter(x=>x.party===party&&x.status==='Posted').map(x=>({...x,date:x.posted,ref:x.invoice,label:'Service payment · '+x.reference,amount:-x.amount})),
    ...records(db, 'supplierAdvanceAllocation').filter(x=>refs.has(x.document)&&x.status==='Posted').map(x=>({...x,date:x.posted,ref:x.document,label:'Advance · '+x.advance,amount:-x.amount})),
    ...records(db, 'creditOffset')
      .filter((x) => refs.has(x.ref))
      .map((x) => ({ ...x, label: 'Credit · ' + x.source, amount: -x.amount })),
    ...records(db, 'supplierReturn')
      .filter((x) => refs.has(x.ref))
      .map((x) => ({ ...x, label: 'Return · ' + x.reason, amount: -x.amount })),
  ]
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1)),
    )
    .map((x) => ({ ...x, balance: (balance += x.amount) }))
}
export function parseStatement(text) {
  const lines = required(text)
    .split(/\r?\n/)
    .filter((x) => x.trim())
  if (/^date,/i.test(lines[0])) lines.shift()
  ensure(lines.length && lines.length <= 500, 'Use 1 to 500 statement rows.')
  return lines.map((line) => {
    const [day, reference, value, ...rest] = line.split(',').map((s) => s.trim())
    const n = amount(value, -1e10)
    ensure(!rest.length && n, 'Use date,reference,signed whole LKR with no thousands separators.')
    return { posted: date(day), reference: required(reference), amount: n }
  })
}
export const counterActions = {
  'Open till': [
    selling,
    ({ db, u, a, add }) => {
      ensure(!drawer(db, u.id), 'Close the current shift first.')
      return add('shift', { float: amount(a.float, 0), status: 'Open' }, 'TILL')
    },
  ],
  'Close till': [
    selling,
    ({ db, u, a, day, find }) => {
      const s = find('shift')
      ensure(s.user === u.id && s.status === 'Open')
      ensure(!heldBy(db, 'M19.06', t => t.status==='Pending' && t.values.till===s.id), 'Resolve pending offline receipts before closing this till.')
      const counted = amount(a.counted, 0),
        expected = expectedCash(db, s)
      return Object.assign(s, {
        counted,
        expected,
        closed: day,
        note: counted === expected ? '' : required(a.note),
        status: counted === expected ? 'Closed' : 'Pending',
      })
    },
  ],
  'Accept variance': [[], ({ find, u, day }) => { const row = find('shift'); ensure(row.user !== u.id, 'Independent till review required.'); return review(row, u, day, 'Reviewed') }],
  'Hold bill': [
    selling,
    ({ db, a, add }) => {
      ensure(a.lines?.length, 'Add a tyre first.')
      const party = get(db.customers, a.party).id
      const lines = a.lines.map((l) => ({
        id: get(db.products, l.id).id,
        qty: amount(l.qty, 1, 999),
        scanned: l.scanned || [],
      }))
      return add('hold', { party, lines, status: 'Held' }, 'HOLD')
    },
  ],
  'Discard bill': [
    selling,
    ({ find, u }) => {
      const h = find('hold')
      ensure(h.status === 'Held' && (u.role === 'Manager' || h.user === u.id))
      h.status = 'Discarded'
      return h
    },
  ],
  'POS sale': [
    selling,
    ({ db, u, a, find, make, cash, day }) => {
      const shift = drawer(db, u.id)
      ensure(shift, 'Open your till before collecting payments.')
      const lines = a.lines.map((l) => ({
        id: l.id,
        qty: l.qty,
        price: priceFor(db, get(db.products, l.id), a.party, day),
      }))
      const splits = Object.entries(a.payments || {}).filter(([, v]) => Number(v) !== 0)
      const gift = giftPayment(db,a.party,day,a.gift,a.giftAmount)
      ensure(splits.length || gift, 'Enter the payment amount.')
      for (const [m, v] of splits) {
        ensure(
          ['Cash', 'Card demo', 'Bank transfer'].includes(m) && db.tenders.counter.includes(m),
          'Select an enabled tender.',
        )
        amount(v)
      }
      const credit = a.buyback ? find('buyback', a.buyback) : null
      if (credit)
        ensure(
          credit.party === a.party && credit.status === 'Available',
          'Check trade-in ownership and status.',
        )
      if (credit)
        ensure(
          credit.value < total(lines, (l) => l.price * l.qty),
          'Trade-in must be below the merchandise subtotal.',
        )
      const d = make('Sale', {
        party: a.party,
        lines,
        method: splits[0]?.[0] || 'Gift card',
        pos: true,
        tradeIn: credit?.value || 0,
      })
      if (credit) {
        credit.status = 'Used'
        credit.invoice = d.id
        d.tradeIn = credit.id
      }
      if (gift) d.gift = {card:a.gift, amount:gift}
      ensure(gift + total(splits, (p) => Number(p[1])) === d.total, 'Payments must add up to the bill total.')
      if (a.hold) {
        const h = find('hold', a.hold)
        ensure(
          h.status === 'Held' && (u.role === 'Manager' || h.user === u.id),
          'Held bill no longer available.',
        )
        Object.assign(h, { status: 'Sold', invoice: d.id })
      }
      d.shift = shift.id
      if (splits.length + Number(!!gift) > 1) d.originalMethod = d.method = 'Split'
      for (const [m, v] of splits) cash(Number(v), 'Sales', d.id, m)
      return d
    },
  ],
  'Import statement': [
    finance,
    ({ a, rows, add, db }) => {
      let last
      const account = a.account && a.account !== 'Main' ? get(rows('bankAccount'), a.account).name : 'Main'
      for (const r of parseStatement(a.csv)) {
        ensure(
          !rows('bank').some((b) => b.reference === r.reference && (b.account || 'Main') === account),
          'Duplicate bank reference ' + r.reference,
        )
        const matches = unmatched(db).filter(
          (c) =>
            c.amount === r.amount && c.date === r.posted && (r.reference === c.id || r.reference === c.ref),
        )
        last = add('bank', { ...r, account, tx: matches.length === 1 ? matches[0].id : '' }, 'BANK')
      }
      return last
    },
  ],
  'Match bank row': [
    finance,
    ({ a, db, find }) => {
      const r = find('bank')
      ensure(!r.tx && get(unmatched(db), a.tx).amount === r.amount, 'Match an unused equal amount.')
      r.tx = a.tx
      return r
    },
  ],
  'Undo match': [
    finance,
    ({ find }) => {
      const row = find('bank')
      ensure(!row.group, 'This entry belongs to a grouped reconciliation.')
      row.tx = ''
      return row
    },
  ],
  'Receive COD': [
    finance,
    ({ a, db, add }) => {
      const c = get(collections(db), a.id)
      return add(
        'handover',
        {
          tx: c.id,
          ref: c.ref,
          agent: get(db.docs, c.ref).agent,
          amount: amount(a.amount, 1, c.amount - handed(db, c.id)),
          note: required(a.note),
        },
        'COD',
      )
    },
  ],
  'Supplier return': [
    finance,
    ({ a, db, add, move }) => {
      const b = get(db.batches, a.batch),
        d = get(received(db), b.ref),
        l = get(d.lines, b.sku)
      const qty = amount(a.qty, 1, b[a.place]),
        value = l.price * qty
      ensure(!strictPurchase(d) || d.matchedTotal === d.total, 'Complete strict invoice matching before applying a supplier credit.')
      ensure(!d.bill?.tax, 'Use a separate supplier tax adjustment for taxed purchases.')
      const reserved = strictPurchase(d) ? total(records(db, 'supplierPayment').filter(r => r.document === d.id && ['Pending','Approved'].includes(r.status)), 'amount') : 0
      ensure(value <= purchaseLiability(d) - d.paid - reserved, 'Return cannot exceed the unreserved unpaid recognized purchase balance.')
      const row = add(
        'supplierReturn',
        { ref: d.id, amount: value, qty, reason: required(a.reason), batch: b.id },
        'SR',
      )
      move(get(db.products, b.sku), -qty, 'Supplier return', row.id, a.place, { batchId: b.id })
      d.paid += value
      d.returnCredit = (d.returnCredit || 0) + value
      return row
    },
  ],
}
