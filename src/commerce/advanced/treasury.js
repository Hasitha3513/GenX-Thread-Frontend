import {
  get,
  records,
  amount,
  choice,
  date,
  days,
  total,
  finance,
  required,
  ensure,
  review,
} from '../suite/core.js'
import { unmatched, supplierLedger } from '../suite/counter.js'
import { parseRows } from './sourcing.js'
import { taxRegister } from '../billing.js'
export const invoices = (db) =>
  db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed' && d.paid < d.total)
export function collections(db, day) {
  return invoices(db)
    .map((d) => {
      const age = days(d.dueDate || d.date, day),
        promise = records(db, 'promise').find((r) => r.doc === d.id)
      const left = promise ? Math.max(0, promise.amount - (d.paid - promise.baseline)) : 0
      return {
        d,
        age,
        bucket: age <= 0 ? 'Current' : age <= 30 ? '1–30' : age <= 60 ? '31–60' : age <= 90 ? '61–90' : '90+',
        promise,
        left,
        late: left > 0 && promise.due < day,
      }
    })
    .sort((a, b) => b.late - a.late || b.age - a.age)
}
function pick(rows, raw) {
  const ids = required(raw)
    .split(',')
    .map((x) => x.trim())
  ensure(new Set(ids).size === ids.length, 'Repeated ID.')
  return ids.map((id) => get(rows, id))
}
export function compareStatement(db, a) {
  get(db.suppliers, a.supplier)
  const from = date(a.from),
    to = date(a.to, from)
  const lines = supplierLedger(db, a.supplier).filter((x) => x.date >= from && x.date <= to)
  const sent = parseRows(a.lines, 2).map(([id, n]) => ({ id, amount: amount(n, -1e10) }))
  const ids = new Set([...lines, ...sent].map((x) => x.id))
  return {
    supplier: a.supplier,
    from,
    to,
    book: total(lines, 'amount'),
    external: total(sent, 'amount'),
    checks: [...ids].map((id) => {
      const row = lines.find((x) => x.id === id),
        matches = sent.filter((x) => x.id === id),
        value = total(matches, 'amount')
      return {
        id,
        label: row?.label || '—',
        amount: row?.amount || 0,
        value,
        status:
          matches.length > 1
            ? 'Duplicate'
            : !row
              ? 'Supplier only'
              : !matches.length
                ? 'Books only'
                : row.amount !== value
                  ? 'Amount mismatch'
                  : 'Matched',
      }
    }),
  }
}
export function taxReview(db, from, to) {
  const register = taxRegister(db, from, to)
  return [
    ...db.docs.filter(
      (d) =>
        (d.type === 'Sale' && d.status === 'Completed') || (d.type === 'Purchase' && d.status === 'Received'),
    ),
    ...db.returns.filter((r) => r.status === 'Approved'),
  ]
    .filter((x) => {
      const dt = x.completed || x.receivedOn || x.resolved || x.date
      return dt >= from && dt <= to
    })
    .map((x) => {
      const source = x.bill || x,
        lines = register.filter((r) => r.ref === x.id),
        tax = total(
          lines.filter((l) => l.kind !== 'Business levy'),
          'amount',
        ),
        levy = total(
          lines.filter((l) => l.kind === 'Business levy'),
          'amount',
        )
      return { id: x.id, tax, levy, ok: (source.tax || 0) === tax && (source.levy || 0) === levy }
    })
}
export const treasuryActions = {
  'Log promise': [
    finance,
    ({ db, a, add, day }) => {
      const d = get(invoices(db), a.doc)
      return add(
        'promise',
        {
          doc: d.id,
          collector: required(a.collector),
          due: date(a.due, day),
          amount: amount(a.amount, 1, d.total - d.paid),
          baseline: d.paid,
          note: required(a.note),
        },
        'PRM',
      )
    },
  ],
  'Reconcile group': [
    finance,
    ({ a, db, rows, cash, add }) => {
      const bank = pick(
          rows('bank').filter((r) => !r.tx),
          a.bank,
        ),
        book = pick(unmatched(db), a.book),
        fee = amount(a.fee, 0)
      ensure(
        new Set(bank.map((x) => x.account || 'Main')).size === 1 &&
          total(bank, 'amount') + fee === total(book, 'amount'),
        'The bank total plus fees must equal the book total.',
      )
      const r = add(
        'bankGroup',
        { bank: bank.map((b) => b.id), book: book.map((c) => c.id), fee, note: required(a.note) },
        'REC',
      )
      if (fee) {
        cash(-fee, 'Expense', r.id, 'Bank transfer', 'Bank fee · ' + r.note)
        r.book.push(db.cash[0].id)
      }
      bank.forEach((b) => {
        b.tx = r.id
        b.group = r.id
      })
      return r
    },
  ],
  'Receive deposit': [
    finance,
    ({ a, db, rows, add, cash }) => {
      const ref = required(a.reference)
      ensure(!rows('deposit').some((x) => x.reference === ref), 'Deposit reference already used.')
      const r = add(
        'deposit',
        {
          party: get(db.customers, a.party).id,
          reference: ref,
          amount: amount(a.amount),
          method: choice(a.method, ['Cash', 'Bank transfer']),
        },
        'ADV',
      )
      r.left = r.amount
      cash(r.amount, 'Deposit', r.id, r.method, ref)
      return r
    },
  ],
  'Apply deposit': [
    finance,
    ({ db, a, find, add, day }) => {
      const r = find('deposit'),
        d = get(invoices(db), a.doc)
      ensure(d.party === r.party, 'Select the same customer.')
      const held = total(
        db.cheques.filter((c) => c.doc === d.id && ['Pending', 'Deposited'].includes(c.status)),
        'amount',
      )
      const n = amount(a.amount, 1, Math.min(r.left, d.total - d.paid - held))
      d.paid += n
      if (d.paid === d.total) d.settled = day
      r.left -= n
      return add('allocation', { deposit: r.id, party: d.party, doc: d.id, amount: n }, 'APL')
    },
  ],
  'Compare statement': [
    ['Accounts', 'Inventory'],
    ({ db, a, add }) => add('supplierCheck', compareStatement(db, a), 'CMP'),
  ],
  'Propose tax rate': [
    finance,
    ({ db, a, add, day }) => {
      const tax = get(db.taxes, a.tax),
        from = date(a.from, day),
        to = date(a.to, from),
        rate = Number(a.rate)
      ensure(
        !tax.legacy && rate > 0 && rate <= 100 && Math.abs(rate * 100 - Math.round(rate * 100)) < 1e-7,
        'Use a current rule and a percentage up to two decimals.',
      )
      return add(
        'taxVersion',
        {
          tax: tax.id,
          from,
          to,
          rate,
          rule: { ...tax, rate, enabled: true },
          status: 'Pending',
          note: required(a.note),
        },
        'TV',
      )
    },
  ],
  'Approve tax rate': [
    [],
    ({ rows, find, u, day }) => {
      const r = find('taxVersion')
      ensure(r.user !== u.id && r.from >= day, 'Have a second manager review before the effective date.')
      ensure(
        !rows('taxVersion').some(
          (x) => x.tax === r.tax && x.status === 'Approved' && r.from <= x.to && r.to >= x.from,
        ),
        'Tax dates overlap.',
      )
      return review(r, u, day, 'Approved')
    },
  ],
  'Record tax check': [
    finance,
    ({ a, db, day, add }) => {
      const from = date(a.from),
        to = date(a.to, from, day),
        checked = taxReview(db, from, to)
      ensure(
        checked.length && checked.every((r) => r.ok),
        'Resolve inconsistencies or choose a period containing transactions.',
      )
      return add('taxCheck', { from, to, count: checked.length, checked, note: required(a.note) }, 'CHK')
    },
  ],
}
