import { canOpen } from './access.js'

export const statementDefaults = () => ({ customer: true, sales: true, accounts: true, days: 0 })
export function configureStatements(a) {
  const days = Number(a.days)
  if (![0, 7, 30, 90, 365].includes(days)) throw Error('Choose a statement period.')
  return { customer: a.customer === true, sales: a.sales === true, accounts: a.accounts === true, days }
}
export function mayView(db, user, id) {
  if (!user?.id) return false
  if (user.role === 'Customer') return db.statements.customer && id === user.id
  return canOpen(user.role, 'ledgers', db)
}
const seq = (id) => Number(id?.split('-').at(-1)) || 0
export function saleTerms(d) {
  if (d.dueDate) return 'Credit'
  const method = d.originalMethod || d.method
  return (
    {
      'On account': 'Credit',
      'Pay on delivery': 'Cash on delivery',
      'Pay on pickup': 'Cash at pickup',
      'Transfer pending': 'Bank transfer',
    }[method] ||
    method ||
    'Other'
  )
}
export function saleGroup(d) {
  const terms = saleTerms(d)
  return terms.startsWith('Cash') ? 'Cash' : terms
}
// Statements follow issued orders, including open orders. The general ledger recognizes sales on handover.
export function statement(db, user, party = '', from = '', to = '9999', group = '') {
  if (!mayView(db, user, party)) throw Error('Statement unavailable.')
  if (from > to) throw Error('Choose a valid period.')
  const people = new Map(db.customers.filter((c) => !party || c.id === party).map((c) => [c.id, c.name]))
  const sales = db.docs.filter(
    (d) =>
      d.type === 'Sale' &&
      (!party || d.party === party) &&
      (!group || saleGroup(d) === group) &&
      d.date <= to,
  )
  const docs = new Map(sales.map((d) => [d.id, d]))
  const adjustments = db.returns.filter((r) => docs.has(r.doc))
  const rows = []
  function record(d, date, order, kind, ref, amount, method = '', note = '') {
    if (date > to) return
    rows.push({
      party: d.party,
      name: people.get(d.party) || d.name,
      invoice: d.id,
      date,
      order,
      kind,
      ref,
      terms: saleTerms(d),
      method,
      note,
      debit: Math.max(0, amount),
      credit: Math.max(0, -amount),
    })
  }
  const cancellations = new Map(),
    settlements = new Map()
  for (const c of db.cash) {
    const d = docs.get(c.ref)
    if (d && c.category === 'Sales')
      record(d, c.date, seq(c.id), 'Receipt', c.id, -c.amount, c.method, c.method === 'Cheque' ? c.note : '')
    if (d && c.category === 'Cancellation') {
      cancellations.set(d.id, c)
      record(d, c.date, seq(c.id), 'Cancellation refund', c.id, -c.amount, c.method, c.note || '')
    }
    if (c.category === 'Refund' || c.category === 'Exchange')
      settlements.set(c.ref, [...(settlements.get(c.ref) || []), c])
  }
  let unapplied = 0
  for (const r of db.ops || []) {
    if (r.date > to || !people.has(r.party)) continue
    if (r.kind === 'deposit') unapplied += r.amount
    if (r.kind === 'depositRefund') unapplied -= r.amount
    if (r.kind === 'allocation') {
      unapplied -= r.amount
      const d = docs.get(r.doc)
      if (d)
        record(
          d,
          r.date,
          seq(r.id),
          r.original ? 'Deposit reversed' : 'Deposit applied',
          r.id,
          -r.amount,
          'Deposit',
          r.deposit,
        )
    }
  }
  const voids = new Map(db.history.filter((h) => h.event === 'Sale cancelled').map((h) => [h.ref, h]))
  for (const d of sales) {
    record(d, d.date, seq(d.id), 'Invoice', d.id, d.total, '', d.dueDate ? 'Due ' + d.dueDate : '')
    if (d.status === 'Cancelled') {
      const action = cancellations.get(d.id) || voids.get(d.id)
      record(
        d,
        d.cancelledOn || action?.date || d.date,
        seq(action?.id || d.id) - (action ? 0.5 : 0),
        'Cancellation',
        d.id,
        -d.total,
      )
    }
  }
  for (const r of adjustments) {
    if (r.status !== 'Approved') continue
    const d = docs.get(r.doc),
      payouts = settlements.get(r.id) || [],
      c = payouts[0],
      date = r.resolved || c?.date || r.date
    record(
      d,
      date,
      seq(c?.id || r.id) - 0.5,
      r.exchange ? 'Exchange difference' : 'Return credit',
      r.id,
      r.delta,
      '',
      r.qty + ' × ' + r.label,
    )
    for (const c of payouts)
      record(
        d,
        c.date,
        seq(c.id),
        c.amount > 0 ? 'Exchange receipt' : 'Refund paid',
        c.id,
        -c.amount,
        c.method,
        r.id,
      )
  }
  rows.sort((x, y) => x.date.localeCompare(y.date) || x.order - y.order)
  const empty = () => ({ opening: 0, debit: 0, credit: 0, closing: 0 })
  const totals = empty(),
    byParty = new Map([...people].map(([id, name]) => [id, { id, name, ...empty() }]))
  function add(b, r) {
    const net = r.debit - r.credit
    if (r.date < from) b.opening += net
    else {
      b.debit += r.debit
      b.credit += r.credit
    }
    b.closing += net
  }
  for (const r of rows) {
    if (!byParty.has(r.party)) byParty.set(r.party, { id: r.party, name: r.name, ...empty() })
    add(totals, r)
    add(byParty.get(r.party), r)
    r.balance = totals.closing
  }
  const activity = rows.filter((r) => r.date >= from)
  const activityTotals = {
    cash: 0,
    credit: 0,
    other: 0,
    cancelled: 0,
    adjustments: 0,
    received: 0,
    refunded: 0,
  }
  for (const r of activity) {
    if (r.kind === 'Invoice') {
      const type = saleGroup(docs.get(r.invoice))
      activityTotals[type === 'Cash' ? 'cash' : type === 'Credit' ? 'credit' : 'other'] += r.debit
    } else if (r.kind === 'Cancellation') activityTotals.cancelled += r.credit
    else if (r.method) {
      activityTotals.received += r.credit
      activityTotals.refunded += r.debit
    } else activityTotals.adjustments += r.debit - r.credit
  }
  return {
    ...totals,
    unapplied,
    activityTotals,
    activity,
    breakdown: [...byParty.values()],
    sales: sales.filter((d) => d.date >= from),
    returns: adjustments
      .filter((r) => r.date >= from && r.date <= to)
      .map((r) => ({ ...r, terms: saleTerms(docs.get(r.doc)) })),
    receipts: activity.filter((r) => r.method),
  }
}
