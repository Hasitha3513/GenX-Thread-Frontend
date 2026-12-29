import { ensure, get, required, choice, amount, records, total, finance } from '../suite/core.js'
import { batchValue } from '../batches.js'
import { addDays } from '../orders.js'

export function checkOperator(db, u, a) {
  if (!u?.id?.startsWith('staff-')) return
  const staff = records(db, 'staff').find((s) => s.login === u.id)
  ensure(
    staff?.active && staff.role === u.role && staff.branch === (db.branchId || 'HQ'),
    'Staff access changed. Sign in again.',
  )
  ensure(!staff.readOnly, 'This employee has view-only access.')
}
export function journalDiff(before, after) {
  const changes = []
  for (const key of Object.keys(after)) {
    if (['history', 'audit', 'branches', 'sequence', 'revision', 'snapshots', 'requests'].includes(key))
      continue
    const left = before[key],
      right = after[key]
    if (JSON.stringify(left) === JSON.stringify(right)) continue
    if (Array.isArray(right) && right.every((x) => x?.id)) {
      const prev = new Map((left || []).map((x) => [x.id, x]))
      for (const row of right) {
        const prior = prev.get(row.id)
        prev.delete(row.id)
        if (JSON.stringify(prior) !== JSON.stringify(row)) changes.push([key + ' · ' + row.id, prior, row])
      }
      for (const [id, val] of prev) changes.push([key + ' · ' + id, val, null])
    } else changes.push([key, left, right])
  }
  return changes.map(([key, l, r]) => [
    key,
    ...[l, r].map(
      (x) =>
        JSON.stringify(x, (_, v) => (typeof v === 'string' && v.startsWith('data:') ? '[attachment]' : v)) ??
        '—',
    ),
  ])
}
export const summaryOf = (db) => [
  db.docs.length,
  total(db.batches, (b) => b.shop + b.depot),
  batchValue(db),
  total(
    db.docs.filter((d) => d.type === 'Sale' && d.status !== 'Cancelled'),
    (d) => d.total - d.paid,
  ),
  total(db.cash, 'amount'),
]
export function snapshot(db, day) {
  const { branches, snapshots, audit, ...copy } = db
  const entry = { day, values: summaryOf(db), payload: JSON.stringify(copy) }
  db.snapshots = [entry, ...(snapshots || [])].slice(0, 3)
  db.nextBackup = db.interval ? addDays(day, db.interval) : ''
}
export function drill(entry) {
  const copy = JSON.parse(entry.payload)
  ensure(JSON.stringify(summaryOf(copy)) === JSON.stringify(entry.values), 'Snapshot balances differ.')
  return copy
}
export function trace(db, next, u, day, action, ref) {
  const row = { date: day, user: u.id, ref, event: action.op || action.type, changes: journalDiff(db, next) }
  next.audit = [row, ...(db.audit || [])].slice(0, 100)
  if (next.nextBackup && day >= next.nextBackup) snapshot(next, day)
}
export const sharedActions = {
  'Add employee login': [
    [],
    ({ a, db, rows, add }) => {
      const login = 'staff-' + required(a.login).toLowerCase()
      ensure(
        /^staff-[a-z0-9-]{2,24}$/.test(login) && !rows('staff').some((x) => x.login === login),
        'Choose a unique short username.',
      )
      return add(
        'staff',
        {
          login,
          name: required(a.name),
          branch: db.branchId || 'HQ',
          active: true,
          role: choice(a.role, ['Accounts', 'Inventory', 'Sales', 'HR']),
          readOnly: a.mode === 'View only',
        },
        'EMP',
      )
    },
  ],
  'Change employee access': [
    [],
    ({ a, find }) => {
      const account = find('staff')
      ensure(!account.employee && account.role !== 'Employee', 'Manage employee self service in HR files.')
      return Object.assign(account, {
        active: a.state === 'Active',
        role: choice(a.role, ['Accounts', 'Inventory', 'Sales', 'HR']),
        readOnly: a.mode === 'View only',
      })
    },
  ],
  'Backup plan': [
    [],
    ({ db, a, day }) => {
      db.interval = amount(a.interval, 0, 30)
      db.nextBackup = db.interval ? addDays(day, db.interval) : ''
      return { id: 'Schedule' }
    },
  ],
  'Save snapshot': [
    [],
    ({ db, day }) => {
      snapshot(db, day)
      return { id: 'Backup' }
    },
  ],
  'Test restore': [
    [],
    ({ db, a, day, u }) => {
      const entry = db.snapshots?.[a.index]
      ensure(entry, 'Choose a snapshot.')
      drill(entry)
      entry.tested = day
      entry.user = u.id
      return { id: 'Restore drill' }
    },
  ],
  'Match card event': [
    finance,
    ({ db, a, rows, add }) => {
      const event = required(a.event),
        tx = get(db.cash, a.tx),
        doc = get(db.docs, tx.ref)
      const value = amount(a.amount, 1, 1e12),
        kind = choice(a.kind, ['Capture', 'Settlement', 'Refund'])
      ensure(tx.method === 'Card demo' && tx.category === 'Sales', 'Use a simulated card receipt.')
      const current = rows('gateway').filter((x) => x.tx === tx.id)
      const duplicate = rows('gateway').find((x) => x.event === event)
      if (duplicate) {
        ensure(
          duplicate.tx === tx.id && duplicate.action === kind && duplicate.value === value,
          'Conflicting event reference.',
        )
        return duplicate
      }
      ensure(
        kind === 'Capture' ? !current.length : current.some((c) => c.action === 'Capture'),
        'Capture this payment once, before settlement or refund.',
      )
      if (kind === 'Refund') {
        const refunded = total(
          rows('gateway').filter((x) => x.invoice === doc.id && x.action === 'Refund'),
          'value',
        )
        const credit =
          doc.status === 'Cancelled'
            ? doc.total
            : total(
                db.returns.filter((x) => x.doc === doc.id && x.status === 'Approved'),
                (x) =>
                  -total(
                    db.cash.filter((c) => c.ref === x.id && c.method === 'Card demo' && c.amount < 0),
                    'amount',
                  ),
              )
        ensure(refunded + value <= credit, 'Match a cancellation or approved refund first.')
      }
      ensure(
        kind === 'Refund'
          ? total(
              current.filter((x) => x.action === kind),
              'value',
            ) +
              value <=
              tx.amount
          : value === tx.amount && !current.some((x) => x.action === kind),
        'Amount or status conflicts with this receipt.',
      )
      return add('gateway', { event, tx: tx.id, invoice: doc.id, value, action: kind }, 'GW')
    },
  ],
}
