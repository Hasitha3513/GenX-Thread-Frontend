import {
  amount,
  get,
  ensure,
  required,
  choice,
  total,
  date,
  days,
  records,
  finance,
  review,
} from '../suite/core.js'
import { unmatched, collections, expectedCash } from '../suite/counter.js'
import { assetAccounts, liabilities, policies, canReviewRequest } from '../suite/finance.js'
import { canOpen } from '../access.js'
import { bill, effectiveTaxes } from '../billing.js'
import { manualAccount } from '../../domain/operations/posting.ts'
import { journalAccounts } from '../books.js'
import { earnings } from '../performance.js'
import { summaryOf } from '../advanced/shared.js'
import { profit } from '../profit.js'
import { addDays } from '../orders.js'
export const chartNames = [
  ...new Set([
    ...assetAccounts,
    ...liabilities,
    'Supplier credits',
    'Supplier returns in transit',
    'Owner equity',
    'Retained earnings',
    'Sales',
    'Cost of sales',
    'Levy expense',
    'Stock write-offs',
    ...journalAccounts,
  ]),
]
export function chart(db) {
  return chartNames.map(
    (name, i) =>
      records(db, 'accountCode').find((x) => x.name === name) || {
        name,
        code: String(1000 + i * 10),
        group:
          assetAccounts.includes(name) || name.startsWith('Supplier ')
            ? 'Assets'
            : liabilities.includes(name)
              ? 'Liabilities'
              : /equity|earnings/.test(name)
                ? 'Equity'
                : ['Other income', 'Sales'].includes(name)
                  ? 'Income'
                  : 'Expenses',
      },
  )
}
export function inbox(db, user) {
  const rows = [
    ...['approval', 'count', 'shift', 'slip', 'taxVersion', 'advanceReview', 'multi', 'clawback'].flatMap(
      (k) => records(db, k),
    ),
    ...records(db, 'designDraft')
      .filter((x) => x.status === 'Draft')
      .map((x) => ({ ...x, status: 'Pending' })),
    ...['voucher', 'journal', 'return'].flatMap((kind) => db[kind + 's'].map((x) => ({ ...x, kind }))),
  ]
  return rows
    .filter(
      (x) =>
        x.status === 'Pending' &&
        (!user ||
          (!user.readOnly &&
            x.user !== user.id &&
            !(
              x.kind === 'taxVersion' && x.from < new Date(Date.now() + 19800000).toISOString().slice(0, 10)
            ) &&
            (x.kind === 'approval'
              ? canReviewRequest(user, x)
              : user.role === 'Manager' || (user.role === 'Accounts' && x.kind === 'journal')))),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}
export function dayEnd(db, through) {
  const buckets = new Map()
  function add(k, n) {
    buckets.set(k, (buckets.get(k) || 0) + n)
  }
  const cod = collections(db)
  for (const c of db.cash.filter((x) => x.date <= through)) {
    if (cod.includes(c)) {
      const given = total(
        records(db, 'handover').filter((h) => h.tx === c.id && h.date <= through),
        'amount',
      )
      add('COD · ' + (db.docs.find((d) => d.id === c.ref)?.agent || c.ref), c.amount - given)
      add('COD received at desk', given)
    } else if (c.method === 'Cash') {
      if (!c.shift) add('Front desk', c.amount)
    } else if (['Bank transfer', 'Cheque', 'Card demo'].includes(c.method)) {
      const group = records(db, 'bankGroup').find((g) => g.book.includes(c.id) && g.date <= through)
      const b = records(db, 'bank').find(
        (x) => (x.tx === c.id || group?.bank.includes(x.id)) && x.posted <= through,
      )
      add(
        b ? 'Bank · ' + (b.account || 'Main') : c.method === 'Card demo' ? 'Card clearing' : 'Bank clearing',
        c.amount,
      )
    }
  }
  for (const s of records(db, 'shift').filter((s) => s.date <= through))
    add('Drawer · ' + s.id, expectedCash({ ...db, cash: db.cash.filter((c) => c.date <= through) }, s))
  return [...buckets].map(([name, expected]) => ({
    name,
    expected,
    check: records(db, 'reconciliation').find((x) => x.name === name && x.through === through),
  }))
}
export function closeList(db, through) {
  const due = (x) => x.date <= through
  return [
    ['Unmatched receipts', unmatched(db).filter(due)],
    ['Unmatched statement rows', records(db, 'bank').filter((x) => !x.tx && x.posted <= through)],
    [
      'Stock variances',
      records(db, 'count').filter((x) => due(x) && x.status === 'Pending' && x.count !== x.expected),
    ],
    [
      'Unresolved claims',
      records(db, 'claim').filter(
        (x) =>
          due(x) &&
          !['Rejected', 'Closed', 'Approved', 'Resolved', 'Declined', 'Replaced'].includes(x.status),
      ),
    ],
    ['Pending approvals', inbox(db).filter(due)],
    ['Overdue approvals', inbox(db).filter((x) => days(x.date, through) > 7)],
  ]
}
export function scenario(db, a) {
  const rules = effectiveTaxes(db, a.day)
  const preview = rules.map((x) => (x.id === a.tax ? { ...x, rate: +a.rate, enabled: true } : x))
  const calc = (x, list) => bill([{ qty: 1, price: +a[x] || 0 }], a.exempt === x ? [] : list)
  return ['Product', 'Service', 'Delivery'].map((x) => [x, calc(x, rules), calc(x, preview)])
}
export function scopePreview(db, a) {
  const local = a.branch === (db.branchId || 'HQ'),
    p = policies(db),
    limit = a.page === 'purchases' ? p.purchase : (p.limits?.[a.department] ?? p.expense)
  const allowed = local && canOpen(a.role, a.page, db)
  return {
    allowed,
    exportable: allowed && a.role !== 'Agent',
    limit,
    review: allowed && a.role !== 'Manager' && !!limit && +a.amount > limit,
  }
}
export function ownerReport(db, a) {
  const ids = new Set(
    records(db, 'offerAward')
      .filter((x) => x.offer === a.offer && x.date <= a.to)
      .map((x) => x.party),
  )
  const selected = !!(a.sku || a.agent || a.party || a.offer)
  const docs = db.docs.filter(
    (d) =>
      d.type === 'Sale' &&
      (!a.party || a.party === d.party) &&
      (!a.sku || d.lines.some((l) => l.id === a.sku)) &&
      (!a.agent || d.agent === a.agent || d.trips?.some((t) => t.agent === a.agent)) &&
      (!a.offer || ids.has(d.party)),
  )
  function period(from, to) {
    const placed = docs.filter((d) => d.date >= from && d.date <= to && d.status !== 'Cancelled')
    const returns = db.returns.filter((x) => x.status === 'Approved' && docs.some((d) => d.id === x.doc))
    const results = profit({ ...db, docs, returns }, from, to)
    return { placed, booked: total(placed, 'total'), ...results, net: selected ? null : results.net }
  }
  const n = days(a.from, a.to) + 1
  return { current: period(a.from, a.to), previous: period(addDays(a.from, -n), addDays(a.from, -1)) }
}
export function inspectBackup(raw) {
  ensure(typeof raw === 'string' && raw.length < 16000000, 'Select a backup below 16 MB.')
  const { version, data } = JSON.parse(raw)
  ensure(version === 1 && data && Array.isArray(data.branches || []), 'Unsupported backup version.')
  const seen = new Set()
  return [data, ...(data.branches || [])].map((db, i) => {
    const branch = i ? required(db.branchId) : 'HQ'
    ensure(!seen.has(branch), 'Duplicate branch.')
    seen.add(branch)
    for (const key of [
      'docs',
      'products',
      'batches',
      'ops',
      'customers',
      'cash',
      'vouchers',
      'journals',
      'returns',
      'agents',
      'cheques',
      'taxes',
    ]) {
      const list = db[key]
      ensure(
        Array.isArray(list) &&
          list.every((x) => typeof x?.id === 'string') &&
          new Set(list.map((x) => x.id)).size === list.length,
        'Invalid ' + key,
      )
    }
    const serials = records(db, 'unit').map((x) => required(x.serial))
    ensure(
      new Set(serials).size === serials.length &&
        db.batches.every((b) => [b.shop, b.depot, b.cost].every((n) => Number.isFinite(n) && n >= 0)),
      'Check serials and batches.',
    )
    const sums = summaryOf(db)
    ensure(sums.every(Number.isFinite), 'Invalid balances.')
    return [branch, ...sums, serials.length, inbox(db).length]
  })
}
export const backupText = (data) => JSON.stringify({ version: 1, data })
const independent = (r, u) =>
  ensure(r.user !== u.id && r.status === 'Pending', 'Requires a different reviewer and an open request.')
export const officeActions = {
  'Request advance adjustment': [
    finance,
    ({ find, a, rows, add }) => {
      const mode = choice(a.mode, ['Refund', 'Reverse']),
        line = mode === 'Reverse' ? find('allocation') : null
      const dep = find('deposit', line?.deposit || a.id)
      ensure(!line || (!line.reversed && line.amount > 0), 'Allocation already reversed.')
      ensure(
        !rows('advanceReview').some((x) => x.deposit === dep.id && x.status === 'Pending'),
        'Review the open request first.',
      )
      return add(
        'advanceReview',
        {
          mode,
          deposit: dep.id,
          party: dep.party,
          allocation: line?.id,
          amount: line ? line.amount : amount(a.amount, 1, dep.left),
          note: required(a.note),
          status: 'Pending',
        },
        'ARV',
      )
    },
  ],
  'Review advance': [
    [],
    ({ find, a, day, db, add, cash, u }) => {
      const r = find('advanceReview')
      independent(r, u)
      review(r, u, day, choice(a.status, ['Approved', 'Rejected']))
      if (r.status === 'Rejected') return r
      const dep = find('deposit', r.deposit)
      if (r.mode === 'Reverse') {
        const line = find('allocation', r.allocation),
          d = get(db.docs, line.doc)
        ensure(
          !line.reversed &&
            d.paid >= r.amount &&
            d.status === 'Completed' &&
            !db.returns.some((x) => x.doc === d.id && x.status !== 'Rejected'),
          'Resolve invoice changes before reversal.',
        )
        d.paid -= r.amount
        delete d.settled
        dep.left += r.amount
        line.reversed = r.id
        add(
          'allocation',
          { deposit: dep.id, doc: d.id, party: d.party, amount: -r.amount, original: line.id },
          'REV',
        )
      } else {
        ensure(dep.left >= r.amount, 'Deposit balance changed.')
        dep.left -= r.amount
        const row = add(
          'depositRefund',
          { deposit: dep.id, party: dep.party, amount: r.amount, request: r.id },
          'RF',
        )
        cash(-r.amount, 'Deposit', row.id, dep.method, dep.id)
      }
      return r
    },
  ],
  'Cheque follow-up': [
    finance,
    ({ db, day, a, execute, cash, add }) => {
      const c = get(db.cheques, a.id),
        d = get(db.docs, c.doc)
      ensure(
        ['Bounced', 'Withdrawn'].includes(c.status) && d.status === 'Completed' && d.paid < d.total,
        'Choose an open invoice with a failed cheque.',
      )
      const method = choice(a.method, ['Promise', 'Cash', 'Bank transfer', 'Cheque']),
        fee = amount(a.fee, 0)
      const row = add(
        'collectionCase',
        { original: c.id, doc: c.doc, method, fee, promise: date(a.promise, day), note: required(a.note) },
        'COL',
      )
      if (method !== 'Promise') {
        row.amount = amount(a.amount, 1, c.amount)
        execute({
          type: 'paySale',
          id: c.doc,
          method,
          amount: row.amount,
          bank: a.bank,
          chequeNo: a.chequeNo,
          due: a.promise,
        })
        if (method === 'Cheque') {
          db.cheques[0].replaces = c.id
          row.replacement = db.cheques[0].id
        }
      }
      if (fee) cash(-fee, 'Expense', row.id, 'Bank transfer', 'Bank charges · ' + c.id)
      return row
    },
  ],
  'Add bank account': [
    finance,
    ({ a, rows, add }) => {
      const name = required(a.name)
      ensure(
        !['main', ...rows('bankAccount').map((x) => x.name.toLowerCase())].includes(name.toLowerCase()),
        'Duplicate bank account.',
      )
      return add('bankAccount', { name }, 'BANKAC')
    },
  ],
  'Reconcile day end': [
    finance,
    ({ db, day, add, a }) => {
      const through = date(a.through, undefined, day),
        bucket = dayEnd(db, through).find((x) => x.name === a.name)
      ensure(bucket && bucket.expected === +a.expected, 'Refresh cash totals.')
      const actual = amount(a.actual, -1e10)
      return add(
        'reconciliation',
        { through, name: bucket.name, expected: bucket.expected, actual, note: required(a.note) },
        'EOD',
      )
    },
  ],
  'Set account code': [
    finance,
    ({ a, db, add }) => {
      const name = choice(a.name, chartNames),
        code = required(a.code).toUpperCase()
      ensure(!chart(db).some((x) => x.name !== name && x.code === code), 'Code already assigned.')
      return add('accountCode', { name, code, group: required(a.group) }, 'GL')
    },
  ],
  'Submit journal batch': [
    finance,
    ({ a, day, db, add }) => {
      const posting = date(a.posting, undefined, day),
        lines = required(a.lines)
          .split(/\r?\n/)
          .map((line) => {
            const [side, code, value, centre, ...rest] = line.split(',').map((s) => s.trim())
            const account = chart(db).find((x) => x.code === code)
            if (account) manualAccount(db, account.name)
            ensure(
              !rest.length && journalAccounts.includes(account?.name),
              'Use a manual posting code from the chart.',
            )
            return {
              side: choice(side, ['D', 'C']),
              account: account.name,
              code,
              amount: amount(value, 1, 1e9),
              centre: required(centre),
            }
          })
      const debit = total(
        lines.filter((l) => l.side === 'D'),
        'amount',
      )
      ensure(
        debit > 0 &&
          debit ===
            total(
              lines.filter((l) => l.side === 'C'),
              'amount',
            ) &&
          posting > db.closedThrough,
        'Use an open date and equal debits and credits.',
      )
      return add(
        'multi',
        { posting, lines, amount: debit, note: required(a.note), status: 'Pending' },
        'BATCH',
      )
    },
  ],
  'Review journal batch': [
    [],
    ({ a, find, db, day, u, next }) => {
      const r = find('multi')
      independent(r, u)
      review(r, u, day, choice(a.status, ['Approved', 'Rejected']))
      if (r.status === 'Rejected') return r
      ensure(r.posting > db.closedThrough, 'Posting period closed.')
      for(const line of r.lines) manualAccount(db,line.account)
      const credits = r.lines.filter((l) => l.side === 'C').map((x) => ({ ...x }))
      for (const d of r.lines.filter((l) => l.side === 'D')) {
        let left = d.amount
        for (const c of credits) {
          const n = Math.min(left, c.amount)
          if (!n) continue
          ensure(c.account !== d.account, 'A posting cannot debit and credit the same account.')
          db.journals.unshift({
            id: next('JV'),
            batch: r.id,
            status: 'Posted',
            debit: d.account,
            credit: c.account,
            date: r.posting,
            user: r.user,
            reviewer: u.id,
            reviewed: day,
            note: r.note + ' · ' + d.centre + ' / ' + c.centre,
            amount: n,
          })
          c.amount -= n
          left -= n
        }
      }
      return r
    },
  ],
  'Reverse journal batch': [
    [],
    ({ a, db, find, next, u, day }) => {
      const r = find('multi'),
        posting = date(a.posting, r.posting, day)
      ensure(
        r.status === 'Approved' && !r.reversal && posting > db.closedThrough,
        'Choose a posted batch and an open reversal date.',
      )
      r.reversal = posting
      for (const j of db.journals.filter((j) => j.batch === r.id))
        db.journals.unshift({
          ...j,
          id: next('JV'),
          original: j.id,
          date: posting,
          debit: j.credit,
          credit: j.debit,
          user: u.id,
          note: required(a.note),
        })
      return r
    },
  ],
  'Link payroll agent': [
    finance,
    ({ a, find, db, add, rows }) => {
      const agent = get(db.agents, a.agent).id,
        employee = find('employee', a.employee).id
      ensure(!rows('payLink').some((x) => x.agent === agent || x.employee === employee), 'Already linked.')
      return add('payLink', { agent, employee }, 'LINK')
    },
  ],
  'Request commission recovery': [
    finance,
    ({ a, db, add, rows }) => {
      const payout = get(db.payouts, a.id),
        { month, agent } = payout
      const balance = earnings(db, agent, month).balance
      ensure(
        balance < 0 &&
          !rows('clawback').some((r) => r.agent === agent && r.month === month && r.status === 'Pending'),
        'No unrecovered overpayment.',
      )
      const period = addDays(month + '-28', 4).slice(0, 7)
      ensure(!db.payouts.some((x) => x.agent === agent && x.month === period), 'Next period already paid.')
      return add(
        'clawback',
        {
          agent,
          month,
          period,
          payout: payout.id,
          amount: -balance,
          status: 'Pending',
          note: required(a.note),
        },
        'ADJ',
      )
    },
  ],
  'Review commission recovery': [
    [],
    ({ a, db, u, day, find }) => {
      const r = find('clawback')
      independent(r, u)
      if (a.status === 'Approved')
        ensure(
          earnings(db, r.agent, r.month).balance === -r.amount &&
            !db.payouts.some((x) => x.agent === r.agent && x.month === r.period),
          'Payout changed.',
        )
      return review(r, u, day, choice(a.status, ['Approved', 'Rejected']))
    },
  ],
}
