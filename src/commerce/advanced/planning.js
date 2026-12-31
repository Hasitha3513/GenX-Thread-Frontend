import { moduleEnabled } from '../../domain/rules/entitlements.js'
import {
  get,
  records,
  total,
  required,
  ensure,
  date,
  choice,
  amount,
  finance,
  supply,
  review,
} from '../suite/core.js'
import { staffStatus } from '../hr/permissions.js'
import { validateRun } from '../hr/payroll.js'
import { branches, demand, payEstimate, reportSources, reportRows } from '../suite/management.js'
import { month } from '../suite/finance.js'
import { profit } from '../profit.js'
import { addDays } from '../orders.js'
import { free } from '../suite/crm.js'
export function consolidated(root, from, to) {
  const parts = branches(root).map((b) => {
    const { net, revenue, incomplete } = profit(b, from, to)
    const effective = records(b, 'capital')
      .filter((x) => x.from <= to)
      .sort((a, b) => b.from.localeCompare(a.from))[0]
    return {
      name: b.branchName || 'Head office',
      revenue,
      net,
      incomplete,
      capital: effective?.amount ?? b.settings.capital,
      from: effective?.from || 'Base',
    }
  })
  const net = total(parts, 'net'),
    capital = total(parts, 'capital')
  const internal = total(
    records(root, 'transfer').filter((x) => x.date >= from && x.date <= to),
    (x) => x.qty * x.cost,
  )
  return {
    parts,
    net,
    capital,
    internal,
    revenue: total(parts, 'revenue'),
    roi: capital ? (100 * net) / capital : null,
  }
}
export function scenario(db, a, day) {
  const p = get(db.products, a.sku),
    supplier = get(db.suppliers, a.supplier).id
  const lead = amount(a.lead, 1, 365),
    minimum = amount(a.minimum, 1),
    buffer = amount(a.buffer, 0),
    variance = amount(a.variance, 0, 500)
  const history = get(demand(db, day), a.sku),
    units = amount(a.units, 0)
  const daily = (units * (1 + variance / 100)) / 30,
    available = free(db, p, day) + history.onOrder
  const reorder = Math.ceil(daily * lead) + buffer
  const due = daily
    ? addDays(day, Math.max(-3650, Math.min(36500, Math.floor((available - buffer) / daily) - lead)))
    : available < buffer
      ? day
      : 'No demand'
  return {
    sku: p.id,
    supplier,
    lead,
    minimum,
    buffer,
    variance,
    units,
    available,
    reorder,
    due,
    qty: available <= reorder ? Math.max(minimum, reorder + Math.ceil(daily * 30) - available) : 0,
  }
}
export const currentTime = () => new Date(Date.now() + 19800000).toISOString().slice(11, 16)
export function entitled(db, r, day) {
  if (!moduleEnabled(db, 'scheduled-reports', day)) return false
  const member = records(db, 'staff').find((x) => x.id === r.recipient)
  return (
    staffStatus(db, member, day) === 'Active' &&
    member.role === 'Accounts' &&
    r.branch === (db.branchId || 'HQ') &&
    member.branch === r.branch
  )
}
export function dueReports(db, day, time) {
  return records(db, 'schedule').filter((r) => r.active && (r.due < day || (r.due === day && r.time <= time)))
}
export const planningActions = {
  'Record invested capital': [
    [],
    ({ a, add, rows, db }) => {
      const from = date(a.from)
      ensure(
        from > db.closedThrough && !rows('capital').some((r) => r.from === from),
        'Use a distinct date after the last close.',
      )
      return add('capital', { from, amount: amount(a.amount, 0), note: required(a.note) }, 'CAP')
    },
  ],
  'Save supply scenario': [
    supply,
    ({ db, a, add, day }) => add('scenario', { name: required(a.name), ...scenario(db, a, day) }, 'PLAN'),
  ],
  'Schedule report': [
    [],
    ({ a, add, db, day }) => {
      const r = {
        source: choice(a.source, Object.keys(reportSources)),
        recipient: a.recipient,
        branch: db.branchId || 'HQ',
        due: date(a.due, day),
        time: required(a.time),
        frequency: choice(a.frequency, ['Once', 'Daily', 'Weekly']),
        active: true,
      }
      ensure(
        entitled(db, r, day) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time),
        'Choose an active Accounts login at this branch and a valid time.',
      )
      return add('schedule', r, 'SCH')
    },
  ],
  'Pause report': [
    [],
    ({ find }) => {
      const r = find('schedule')
      r.active = false
      return r
    },
  ],
  'Run due reports': [
    [],
    ({ db, day, add }) => {
      const due = dueReports(db, day, currentTime())
      ensure(due.length, 'No reports due.')
      let last
      for (const r of due) {
        const valid = entitled(db, r, day)
        const from = addDays(day, -29)
        const data = valid
          ? reportRows(db, r.source).filter(
              (row) => r.source === 'Inventory' || (row[0] >= from && row[0] <= day),
            )
          : []
        last = add(
          'reportRun',
          {
            schedule: r.id,
            due: r.due,
            source: r.source,
            recipient: r.recipient,
            branch: r.branch,
            status: valid ? 'Ready' : 'Blocked · access revoked',
            data,
          },
          'RUN',
        )
        if (r.frequency === 'Once' || !valid) r.active = false
        else
          do {
            r.due = addDays(r.due, r.frequency === 'Daily' ? 1 : 7)
          } while (r.due <= day)
      }
      return last
    },
  ],
  'Prepare payslip': [
    finance,
    ({ a, db, day, add, rows }) => {
      const employee = a.employee,
        period = month(a.period),
        base = payEstimate(db, employee, period)
      ensure(
        period <= day.slice(0, 7) &&
          !rows('payroll').some((x) => x.employee === employee && x.period === period),
        'Invalid or paid month.',
      )
      validateRun(db, employee, period, day)
      if (base.hr)
        ensure(
          a.confirmed && +a.additions === 0 && +a.deductions === 0,
          'Prepare managed staff in HR & payroll after checking contributions.',
        )
      const additions = amount(a.additions, 0),
        deductions = amount(a.deductions, 0, base.net + additions - 1)
      for (const r of rows('slip'))
        if (r.employee === employee && r.period === period && ['Pending', 'Approved'].includes(r.status))
          r.status = 'Superseded'
      return add(
        'slip',
        {
          employee,
          period,
          base,
          additions,
          deductions,
          net: base.net + additions - deductions,
          note: required(a.note),
          status: 'Pending',
        },
        'SLIP',
      )
    },
  ],
  'Review payslip': [
    [],
    ({ a, db, u, day, find }) => {
      const r = find('slip')
      ensure(r.user !== u.id, 'A different operator must review.')
      if (a.status === 'Approved') validateRun(db, r.employee, r.period, day)
      ensure(
        JSON.stringify(r.base) === JSON.stringify(payEstimate(db, r.employee, r.period)),
        'Attendance changed. Prepare a new slip.',
      )
      return review(r, u, day, choice(a.status, ['Approved', 'Rejected']))
    },
  ],
}
