import { deputy, policyLimit } from '../../domain/operations/governance.ts'
import { records, total, get, amount, required, date, choice, finance, review, ensure, days } from './core.js'
import { ledger, trial } from '../books.js'
import { lineShare } from '../billing.js'
import { sliceParts } from '../batches.js'
import { purchaseLiability, purchasePayable } from '../../domain/rules/purchaseMatching.js'
import { addDays } from '../orders.js'
export const assetAccounts = [
  'Receivable allowance',
  'Supplier credits',
  'Supplier advances',
  'Asset disposal clearing',
  'Supplier returns in transit',
  'Cash & bank',
  'Equipment',
  'Branch clearing',
  'Inventory',
  'Trade receivables',
  'Input tax',
  'Prepayments',
  'Accrued income',
  'Petty cash',
  'Accumulated depreciation',
]
export const liabilities = [
  'Trade payables',
  'Goods received clearing',
  'Accrued expenses',
  'Output tax',
  'Levy payable',
  'Customer advances',
  'Gift card liability',
]
export const openAccounts = [...assetAccounts, ...liabilities, 'Owner equity', 'Retained earnings']
export const costCentres = [
  'Transport',
  'Rent',
  'Salaries',
  'Operations',
  'Utilities',
  'Maintenance',
  'Other',
]
const pnl = [
  'Sales',
  'Cost of sales',
  'Operating expenses',
  'Other income',
  'Depreciation expense',
  'Stock write-offs',
  'Levy expense',
]
export const policies = (db) => ({
  ...{ margin: 0, expense: 100000, purchase: 0, terms: 30 },
  ...db.controls,
})
export function gate(db, u, a, day) {
  const revision = a.type === 'operation' && a.op === 'Issue revision'
  if (revision) ensure(['Manager', 'Sales'].includes(u.role), 'This action is unavailable for your role.')
  if (u.role === 'Manager' && !revision && !['Quote', 'offer'].includes(a.type)) return
  const policy = policies(db)
  policy.purchase = policyLimit(db,day,'Purchase',policy.purchase)
  if (
    a.type === 'entry' &&
    a.direction === 'Expense' &&
    +a.amount > policyLimit(db,day,'Expense',policy.limits?.[a.category] ?? policy.expense)
  )
    return 'Expense'
  if (a.type === 'order' && policy.purchase && get(db.docs, a.id).total > policy.purchase) return 'Purchase'
  if (policy.margin) {
    const lines = revision
      ? [{ id: a.sku, price: a.price }]
      : a.type === 'Quote'
        ? a.lines
        : a.type === 'offer'
          ? [{ id: get(db.deals, a.id).sku, price: a.price }]
          : []
    if (
      lines?.some((l) => {
        const p = get(db.products, l.id),
          price = +(l.price ?? p.price)
        return price < p.price && price * (100 - policy.margin) < p.cost * 100
      })
    )
      return 'Discount'
  }
}
// Evaluate the exact invoice on the disposable transaction copy. Freight and
// collected taxes are not merchandise. Keep the per-line floor on mixed carts.
export function marginSnapshot(db, d) {
  const floor = policies(db).margin
  const lines = d.lines.map((l) => {
    const net = l.price * l.qty - lineShare(d, l, d.bill.discount)
    return { sku: l.id, qty: l.qty, net, cost: l.issueCost, serials: l.serials || [] }
  })
  return {
    floor,
    party: d.party,
    total: d.total,
    shift: d.shift || '',
    lines,
    net: d.bill.merchandise,
    cost: total(lines, 'cost'),
  }
}
export function belowFloor(snapshot) {
  return snapshot.floor > 0 && snapshot.lines.some((l) => l.net * (100 - snapshot.floor) < l.cost * 100)
}
export function canReviewRequest(u, r, db, day) {
  return (
    r.status === 'Pending' &&
    u.id !== r.user &&
    (u.role === 'Manager' ||
      (db && deputy(db, day, u, r)) ||
      (u.role === 'Accounts' && r.role === 'Manager' && ['Margin', 'Discount'].includes(r.reason)))
  )
}

export function sheet(db, asOf = '9999') {
  const balances = trial(ledger(db, '', asOf))
  const grouped = { Assets: [], Liabilities: [], Equity: [] }
  let earnings = 0
  for (const b of balances) {
    const net = b.dr - b.cr
    if (pnl.includes(b.name)) earnings -= net
    else if (assetAccounts.includes(b.name)) grouped.Assets.push([b.name, net])
    else if (liabilities.includes(b.name)) grouped.Liabilities.push([b.name, -net])
    else grouped.Equity.push([b.name, -net])
  }
  grouped.Equity.push(['Cumulative profit', earnings])
  const totals = Object.fromEntries(
    Object.entries(grouped).map(([key, rows]) => [key, total(rows, (r) => r[1])]),
  )
  return { grouped, totals, earnings, cash: grouped.Assets.find(([k]) => k === 'Cash & bank')?.[1] || 0 }
}
export function payables(db, day) {
  return [...db.docs.filter((d) => purchasePayable(d) && purchaseLiability(d) > d.paid), ...records(db,'serviceInvoice').filter(d=>d.status==='Approved'&&d.amount>d.paid).map(d=>({...d,name:db.suppliers.find(s=>s.id===d.party)?.name||d.party,receivedOn:d.reviewed,service:true}))]
    .map((d) => {
      const due = d.payBy || addDays(d.receivedOn || d.date, policies(db).terms),
        late = days(due, day)
      return {
        id: d.id,
        name: d.name,
        due,
        late,
        amount: (d.service?d.amount:purchaseLiability(d)) - d.paid,
        band:
          late <= 0 ? 'Current' : late <= 30 ? '1–30' : late <= 60 ? '31–60' : late <= 90 ? '61–90' : '91+',
      }
    })
}
export function forecast(db, day, n) {
  const end = addDays(day, n)
  const outgoing = total(
    payables(db, day).filter((x) => x.due <= end),
    'amount',
  )
  const incoming = total(
    db.docs.filter((d) => d.type === 'Sale' && d.status !== 'Cancelled' && (d.dueDate || d.date) <= end),
    (d) => d.total - d.paid,
  )
  const scheduled = total(
    records(db, 'planned').filter((x) => day <= x.due && x.due <= end),
    'amount',
  )
  return { incoming, outgoing, scheduled, balance: sheet(db, day).cash + incoming - outgoing + scheduled }
}
// Allocate merchandise and cost by original FIFO parts, including partial returns.
export function contribution(db, key) {
  const groups = new Map()
  function add(d, l, part, net, cost, n) {
    const p = get(db.products, l.id)
    const name = {
      Product: l.label,
      Brand: p.brand,
      Size: p.size,
      Customer: d.name,
      Agent: db.agents.find((x) => x.id === d.agent)?.name || 'Direct',
      Batch: part.batch || 'Legacy',
    }[key]
    const r = groups.get(name) || { name, units: 0, net: 0, cost: 0 }
    r.units += n
    r.net += net
    r.cost += cost
    groups.set(name, r)
  }
  for (const d of db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed')) {
    for (const l of d.lines) {
      let skip = 0
      const parts = l.parts || [{ qty: l.qty, cost: l.cost }]
      for (const p of parts) {
        add(
          d,
          l,
          p,
          l.price * p.qty - lineShare(d, l, d.bill?.discount || 0, skip, p.qty),
          p.cost * p.qty,
          p.qty,
        )
        skip += p.qty
      }
      skip = 0
      for (const r of db.returns
        .filter((r) => r.status === 'Approved' && r.doc === d.id && r.sku === l.id)
        .reverse()) {
        let refunded = 0
        const original = r.returnParts?.length ? r.returnParts : sliceParts(parts, skip, r.qty)
        for (const p of original) {
          const value = l.price * p.qty - lineShare(d, l, d.bill?.discount || 0, skip, p.qty)
          add(d, l, p, -value, r.restock ? -p.cost * p.qty : 0, -p.qty)
          skip += p.qty
          refunded += value
        }
        if (r.exchange) {
          const x = get(db.products, r.exchange)
          let i = 0
          for (const p of r.parts || [{ qty: r.qty, cost: x.cost }]) {
            const share = (m) => Math.round(((refunded + (r.net ?? r.delta)) * m) / r.qty)
            add(
              d,
              { ...x, label: x.brand + ' ' + x.name + ' · ' + x.size },
              p,
              share(i + p.qty) - share(i),
              p.cost * p.qty,
              p.qty,
            )
            i += p.qty
          }
        }
      }
    }
  }
  return [...groups.values()].map((x) => ({ ...x, gross: x.net - x.cost })).sort((a, b) => b.gross - a.gross)
}
export const month = (v) => {
  date(required(v) + '-01')
  return v
}
export const financeActions = {
  'Set limits': [
    [],
    ({ db, a }) => {
      db.controls = {
        ...policies(db),
        margin: amount(a.margin, 0, 99),
        expense: amount(a.expense, 0),
        purchase: amount(a.purchase, 0),
        terms: amount(a.terms, 0, 365),
      }
      return { id: 'Policy' }
    },
  ],
  'Department limit': [
    [],
    ({ db, a }) => {
      db.controls ??= {}
      db.controls.limits ??= {}
      db.controls.limits[choice(a.department, costCentres)] = amount(a.limit, 0)
      return { id: a.department }
    },
  ],
  'Review request': [
    finance,
    ({ db, find, a, u, day, execute }) => {
      const request = find('approval')
      ensure(
        canReviewRequest(u, request, db, day),
        'A different authorized reviewer is required for a pending request.',
      )
      const r = review(request, u, day, a.approve ? 'Approved' : 'Rejected')
      if (a.approve) {
        r.ref = execute(r.action, r)
        if (r.margin) {
          const current = marginSnapshot(db, get(db.docs, r.ref))
          ensure(
            JSON.stringify(current) === JSON.stringify(r.margin),
            'Price, margin, stock assignment or till changed. Reject and resubmit.',
          )
        }
      }
      return r
    },
  ],
  'Withdraw checkout': [
    ['Customer'],
    ({ find, u, day }) => {
      const row = find('approval')
      ensure(row.user === u.id && row.action.type === 'checkout' && row.margin, 'Not your checkout.')
      return review(row, u, day, 'Withdrawn')
    },
  ],
  'Opening balance': [
    [],
    ({ a, db, day, add }) => {
      const debit = choice(a.debit, openAccounts),
        credit = choice(a.credit, openAccounts)
      ensure(debit !== credit && a.asOf > db.closedThrough, 'Choose different accounts in an open period.')
      return add(
        'opening',
        {
          asOf: date(a.asOf, '1900-01-01', day),
          debit,
          credit,
          amount: amount(a.amount),
          note: required(a.note),
        },
        'OB',
      )
    },
  ],
  'Register asset': [
    finance,
    ({ a, add, cash }) => {
      const x = add(
        'asset',
        {
          name: required(a.name),
          value: amount(a.value),
          months: amount(a.months, 1, 600),
          residual: amount(a.residual, 0, +a.value - 1),
          category: required(a.category),
        },
        'FA',
      )
      cash(-x.value, 'Asset', x.id, 'Bank transfer', x.name)
      return x
    },
  ],
  Depreciate: [
    finance,
    ({ a, day, find, rows, add }) => {
      const x = find('asset'),
        period = day.slice(0, 7),
        entries = rows('depreciation').filter((r) => r.asset === x.id)
      ensure(!x.disposed,'Asset already disposed.')
      ensure(!rows('assetDisposal').some(r=>r.asset===x.id&&['Pending','Approved'].includes(r.status)), 'Resolve the open asset disposal before depreciating.')
      ensure(day>=x.date,'Depreciation cannot precede acquisition.')
      ensure(
        entries.length < x.months && !entries.some((r) => r.period === period),
        'Already posted this month or fully depreciated.',
      )
      const n =
        Math.round(((x.value - x.residual) * (entries.length + 1)) / x.months) - total(entries, 'amount')
      return add('depreciation', { asset: x.id, period, amount: n }, 'DEP')
    },
  ],
  'Set budget': [
    finance,
    ({ a, rows, add }) => {
      const period = month(a.month),
        category = choice(a.category, costCentres),
        value = amount(a.amount, 0)
      const old = rows('budget').find((x) => x.period === period && x.category === category)
      return old ? Object.assign(old, { amount: value }) : add('budget', { period, category, amount: value })
    },
  ],
  'Plan cash flow': [
    finance,
    ({ a, day, add }) =>
      add('planned', {
        due: date(a.due, day),
        note: required(a.note),
        amount: amount(a.amount) * (a.direction === 'Out' ? -1 : 1),
      }),
  ],
  'Close year': [
    [],
    ({ a, day, db, add }) => {
      const through = date(a.through)
      ensure(
        through < day && through > db.closedThrough && (!db.yearEnd || through > db.yearEnd),
        'Choose a later financial year end before today.',
      )
      ensure(
        !db.journals.some((j) => j.date <= through && j.status === 'Pending'),
        'Review pending journals first.',
      )
      const snapshot = sheet(db, through)
      db.yearEnd = db.closedThrough = through
      return add(
        'close',
        {
          through,
          note: required(a.note),
          balances: snapshot.grouped,
          ...snapshot.totals,
          earnings: snapshot.earnings,
        },
        'FY',
      )
    },
  ],
}
