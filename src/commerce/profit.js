import { journalImpact } from './books.js'
import { sum } from '../domain/rules/sum.js'
import { costOf } from './batches.js'

export function profit(db, from, to) {
  const within = (date) => date >= from && date <= to
  const invoices = db.docs.filter(
    (d) => d.type === 'Sale' && d.status === 'Completed' && within(d.completed || d.date),
  )
  const returns = db.returns.filter((r) => r.status === 'Approved' && within(r.resolved || r.date))
  const cash = db.cash.filter((c) => within(c.date))
  const billed = sum(invoices, (d) => d.total - (d.bill?.tax || 0))
  const changes = sum(returns, (r) => r.net ?? r.delta)
  const levy = sum(invoices, (d) => d.bill?.levy || 0) + sum(returns, (r) => r.levy || 0)
  const cost = sum(invoices, (d) => sum(d.lines, (l) => l.issueCost ?? l.cost * l.qty))
  const reversed = sum(
    db.returns.filter(
      (r) => r.status === 'Approved' && r.restock && within(r.restockedOn || r.resolved || r.date),
    ),
    (r) =>
      r.returnCost ??
      (db.docs.find((d) => d.id === r.doc)?.lines.find((l) => l.id === r.sku)?.cost || 0) * r.qty,
  )
  const replacements = sum(returns, (r) => r.issueCost ?? 0)
  const writeoffs = sum(
    db.moves.filter((m) => m.ref === 'Adjustment' && m.qty < 0 && within(m.date)),
    (m) => costOf(m.parts || []),
  )
  const gross = billed + changes - cost + reversed - replacements
  const other = sum(
    cash.filter((c) => c.category === 'Other income'),
    (c) => c.amount,
  )
  const expenses =
    sum(
      (db.ops || []).filter((p) => p.kind === 'payroll' && p.hr && within(p.date)),
      (p) => p.cost - p.net,
    ) -
    sum(
      cash.filter((c) => c.category === 'Expense'),
      (c) => c.amount,
    )
  const journals =
    journalImpact(db, from, to) -
    sum(
      (db.ops || []).filter((x) => x.kind === 'depreciation' && within(x.date)),
      (x) => x.amount,
    )
  const net = gross + other - expenses - writeoffs - levy + journals
  const capital =
    (db.ops || [])
      .filter((x) => x.kind === 'capital' && x.from <= to)
      .sort((a, b) => b.from.localeCompare(a.from))[0]?.amount ?? db.settings.capital
  return {
    gross,
    revenue: billed + changes,
    net,
    capital,
    roi: capital ? (net / capital) * 100 : null,
    rows: [
      ['Completed sales incl. freight, excluding taxes', billed],
      ['Refunds and exchange differences', changes],
      ['Cost of tyres issued', -cost],
      ['Cost of tyres restocked', reversed],
      ['Replacement tyres', -replacements],
      ['Gross profit', gross],
      ['Other income', other],
      ['Operating expenses incl. incentives', -expenses],
      ['Business levies', -levy],
      ['Stock written off', -writeoffs],
      ['Posted journal adjustments', journals],
      ['Net profit / loss', net],
    ],
    incomplete:
      returns.some((r) => r.exchange && r.issueCost == null) ||
      db.moves.some((m) => within(m.date) && m.ref === 'Adjustment' && m.qty < 0 && !m.parts),
  }
}
