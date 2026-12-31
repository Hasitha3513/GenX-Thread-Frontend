import { purchasePayable, purchaseLiability } from '../../domain/rules/purchaseMatching.js'
import { free } from '../suite/crm.js'
import { lineShare } from '../billing.js'
import { batchValue } from '../batches.js'
import { dateKey, sum, summary, openBalance, label, alerts, stockState } from '../domain.js'
export function reports(db, from, to) {
  const { cash, sales } = summary(db, from, to)
  const within = (x) => x.date >= from && x.date <= to
  const docs = db.docs.filter(within)
  const dues = (type) =>
    db.docs
      .filter((d) => d.type === type && openBalance(d) > 0 && (type === 'Sale' || purchasePayable(d)))
      .map((d) => [d.id, d.name, d.date, purchaseLiability(d), d.paid, openBalance(d)])
  const dueCols = ['Document', 'Party', 'Date', 'Total', 'Paid or credited', 'Outstanding']
  const products = db.products
  const byItem = products
    .map((p) => {
      const rows = sales.flatMap((d) =>
        d.lines
          .filter((l) => l.id === p.id)
          .map((l) => ({ ...l, discount: lineShare(d, l, d.bill?.discount || 0) })),
      )
      return [
        label(p),
        sum(rows, (l) => l.qty),
        sum(rows, (l) => l.qty * l.price - l.discount),
        sum(rows, (l) => l.issueCost ?? l.cost * l.qty),
        sum(rows, (l) => l.qty * l.price - l.discount - (l.issueCost ?? l.qty * l.cost)),
      ]
    })
    .filter((r) => r[1])
    .sort((a, b) => b[1] - a[1])
  const cats = [...new Set(cash.map((c) => c.category))]
  const row = (title, cols, data, totalAt, snapshot = false) => ({ title, cols, data, totalAt, snapshot })
  return [
    row(
      'Sales register',
      ['Invoice', 'Date', 'Customer', 'Channel', 'Status', 'Gross sales'],
      sales.map((d) => [d.id, d.date, d.name, d.online ? 'Online' : 'Counter', d.status, d.total]),
      5,
    ),
    row('Sales by tyre', ['Tyre', 'Units', 'Revenue', 'Cost', 'Gross margin'], byItem, 4),
    row(
      'Cash flow',
      ['Category', 'Entries', 'Inflow', 'Outflow', 'Net cash'],
      cats.map((c) => {
        const group = cash.filter((r) => r.category === c)
        return [
          c,
          group.length,
          sum(group, (r) => Math.max(0, r.amount)),
          -sum(group, (r) => Math.min(0, r.amount)),
          sum(group, (r) => r.amount),
        ]
      }),
      4,
    ),
    row(
      'Operating expenses',
      ['Date', 'Category', 'Description', 'Amount'],
      cash.filter((r) => r.category === 'Expense').map((c) => [c.date, c.note, c.ref, -c.amount]),
      3,
    ),
    row('Accounts receivable', dueCols, dues('Sale'), 5, true),
    row('Accounts payable', dueCols, dues('Purchase'), 5, true),
    row(
      'Stock valuation',
      ['Tyre', 'Showroom', 'Warehouse', 'Latest unit cost', 'Batch value'],
      products.map((p) => [label(p), p.shop, p.depot, p.cost, batchValue(db, p.id)]),
      4,
      true,
    ),
    row(
      'Reorder list',
      ['Tyre', 'Available', 'Minimum', 'Status'],
      alerts(db).map((p) => [label(p), Math.max(0, free(db, p, dateKey())), p.min, stockState(p, db)]),
      null,
      true,
    ),
    row(
      'Purchases',
      ['Reference', 'Supplier', 'Date', 'Status', 'Total'],
      docs
        .filter((d) => d.type === 'Purchase' && d.status !== 'Cancelled')
        .map((d) => [d.id, d.name, d.date, d.status, d.total]),
      4,
    ),
    row(
      'Quotations',
      ['Reference', 'Customer', 'Valid until', 'Status', 'Quoted'],
      docs.filter((d) => d.type === 'Quote').map((d) => [d.id, d.name, d.expiry, d.status, d.total]),
      null,
    ),
    row(
      'Returns & exchanges',
      ['Reference', 'Date', 'Invoice', 'Type', 'Status', 'Adjustment'],
      db.returns
        .filter(within)
        .map((r) => [r.id, r.date, r.doc, r.exchange ? 'Exchange' : 'Refund', r.status, r.delta || 0]),
      5,
    ),
    row(
      'Stock movements',
      ['Date', 'Tyre', 'Change', 'Reason', 'Reference'],
      db.moves.filter(within).map((m) => [m.date, m.label, m.qty, m.reason, m.ref]),
      null,
    ),
    row(
      'Customer purchases',
      ['Customer', 'Orders', 'Units', 'Gross sales'],
      db.customers
        .map((c) => {
          const list = sales.filter((d) => d.party === c.id)
          return [
            c.name,
            list.length,
            sum(list, (d) => sum(d.lines, (l) => l.qty)),
            sum(list, (d) => d.total),
          ]
        })
        .filter((r) => r[1]),
      3,
    ),
  ]
}
