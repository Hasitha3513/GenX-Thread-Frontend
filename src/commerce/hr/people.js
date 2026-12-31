import { assertAcceptedOffer } from './offerRules.js'
import { records, ensure, required, amount, date, total, choice, days, review } from '../suite/core.js'
import { addDays } from '../orders.js'
import {
  people,
  peopleFinance,
  month,
  periodOf,
  unlocked,
  terms,
  policy,
  leaveTypes,
  workers,
  onStaff,
} from './pay.js'
export const contractTypes = ['Permanent', 'Probation', 'Fixed term', 'Casual labour', 'Part time', 'Trainee']
export const bases = ['Monthly', 'Daily', 'Hourly']
export const shifts = ['Day', 'Early', 'Late', 'Night', 'Flexible']
export const statuses = ['Present', 'Half day', 'Leave', 'Absent', 'Unpaid']
const text = (v) =>
  String(v || '')
    .trim()
    .slice(0, 120)
const clock = (value) => {
  ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(value), 'Use a 24-hour time.')
  return +value.slice(0, 2) * 60 + +value.slice(3)
}
export function times(start, end, pause) {
  const delta = (clock(end) - clock(start) + 1440) % 1440
  const duration = delta - amount(pause || 0, 0, 720)
  ensure(
    duration > 0 && duration <= 1200,
    'Check start, end and break minutes. Split shifts longer than 20 hours.',
  )
  return duration / 60
}
export function mark(ctx, old) {
  const { db, a, day, u, rows, find, add } = ctx
  const emp = find('employee', old?.employee || a.employee),
    employee = emp.id,
    shift = date(old?.shift || a.shift, '1900-01-01', day)
  const m = periodOf(shift),
    t = terms(db, employee, m)
  ensure(onStaff(emp, shift), 'Outside employment dates.')
  unlocked(db, employee, m)
  ensure(
    !rows('attendance').some((x) => x !== old && x.employee === employee && x.shift === shift),
    'Duplicate attendance.',
  )
  ensure(!old?.request, 'Cancel the approved leave first.')
  const status = choice(a.status, statuses),
    worked = ['Present', 'Half day'].includes(status)
  let regular = 0,
    hours = 0
  const start = worked ? a.start || '' : '',
    end = worked ? a.end || '' : ''
  const pause = worked ? amount(a.pause || 0, 0, 720) : 0
  if (worked) {
    if (start || end) {
      const duration = times(start, end, pause)
      const max = (t?.standard || 8) * (status === 'Half day' ? 0.5 : 1)
      regular = Math.round(Math.min(max, duration) * 100) / 100
      hours = Math.round(Math.max(0, duration - max) * 100) / 100
    } else {
      ensure(!t, 'Clock in and out times are required.')
      hours = amount(a.hours ?? 0, 0, 24)
    }
  }
  const commission = amount(a.commission || 0, 0)
  const link = rows('payLink').find((x) => x.employee === employee)
  ensure(
    !link || !commission || !db.payouts.some((x) => x.agent === link.agent && x.month === m),
    'Commission already paid to this agent.',
  )
  const data = {
    employee,
    shift,
    status,
    start,
    end,
    pause,
    regular,
    hours,
    commission,
    roster: choice(a.roster || t?.roster || 'Day', shifts),
    site: text(a.site),
    note: text(a.note),
  }
  if (old) {
    add('attendanceEdit', { record: old.id, prior: { ...old }, reason: required(a.note) }, 'EDIT')
    return Object.assign(old, data, { revision: (old.revision || 0) + 1, editedBy: u.id })
  }
  return add('attendance', data, 'ATT')
}
export function leaveBalance(db, id, year, type, m = year + '-12') {
  const allowance = policy(db, m)[type.toLowerCase()]
  const used = total(
    records(db, 'absence').filter(
      (a) => a.employee === id && a.leaveType === type && a.start.startsWith(year) && a.status === 'Approved',
    ),
    'days',
  )
  return allowance == null ? null : allowance - used
}
function personnel(ctx) {
  const { db, a, add, find, rows, day } = ctx
  const prior = a.id ? find('employee') : null
  const code = required(a.code).toUpperCase()
  ensure(!workers(db).some((p) => p !== prior && p.code === code), 'Employee number already exists.')
  const epfNo = text(a.epfNo)
  ensure(
    !epfNo || !workers(db).some((p) => p !== prior && p.epfNo === epfNo),
    'EPF member number already assigned.',
  )
  const joined = prior?.joined || date(a.joined)
  const from = month(a.from)
  ensure(from >= periodOf(joined), 'Use a period on or after joining.')
  if (prior)
    ensure(
      !prior.exit && !rows('payroll').some((x) => x.employee === prior.id && x.period >= from),
      'Cannot change paid periods or exited staff.',
    )
  if (db.closedThrough) ensure(from > periodOf(db.closedThrough), 'Use an open accounting period.')
  const data = {
    code,
    joined,
    epfNo,
    name: required(a.name),
    phone: text(a.phone),
    email: text(a.email),
    emergency: text(a.emergency),
    bank: text(a.bank),
    account: text(a.account),
  }
  ensure(!data.account || /^\d{4}$/.test(data.account), 'Use only four digits.')
  const t = {
    from,
    department: required(a.department),
    title: required(a.title),
    site: required(a.site),
    contract: choice(a.contract, contractTypes),
    basis: choice(a.basis, bases),
    salary: amount(a.salary),
    rate: amount(a.rate, 0),
    allowance: amount(a.allowance, 0),
    standard: amount(a.standard, 1, 16),
    roster: choice(a.roster, shifts),
    until: a.until ? date(a.until, joined) : '',
    note: required(a.note),
  }
  if (prior)
    ensure(
      !rows('employment').some((x) => x.employee === prior.id && x.from > from),
      'A later change is already recorded.',
    )
  const p = prior
    ? Object.assign(prior, data)
    : add('employee', { ...data, department: t.department, salary: t.salary, rate: t.rate }, 'EMP')
  add('employment', { ...t, employee: p.id }, 'TERM')
  for (const account of rows('staff').filter((x) => x.employee === p.id)) account.name = p.name
  if (a.candidate && !prior) {
    const c = find('candidate', a.candidate)
    ensure(c.stage === 'Offered' && !c.employee, 'Offer required.')
    const offer=assertAcceptedOffer(db,c,data,t,day)
    ensure(
      rows('candidate').filter((v) => v.job === c.job && v.stage === 'Hired').length <
        find('vacancy', c.job).spots,
      'No open positions left.',
    )
    c.employee = p.id
    c.stage = 'Hired'
    if(offer){offer.status='Converted';offer.employee=p.id;offer.hiredOn=day}
  }
  return p
}
export const peopleActions = {
  'Save employment': [people, personnel],
  'Mark shift': [peopleFinance, (ctx) => mark(ctx)],
  'Correct shift': [peopleFinance, (ctx) => mark(ctx, ctx.find('attendance'))],
  'Mark crew': [
    peopleFinance,
    (ctx) => {
      const { a } = ctx
      ensure(
        Array.isArray(a.ids) && a.ids.length && a.ids.length === new Set(a.ids).size,
        'Select distinct staff.',
      )
      const list = a.ids.map((employee) => mark({ ...ctx, a: { ...a, employee, commission: 0 } }))
      return ctx.add('crewLog', { shift: a.shift, records: list.map((r) => r.id) }, 'CREW')
    },
  ],
  'Plan shifts': [
    people,
    ({ a, db, find, add, rows }) => {
      const emp = find('employee', a.employee),
        start = date(a.start),
        end = date(a.end, start)
      ensure(
        days(start, end) <= 90 && onStaff(emp, start) && onStaff(emp, end),
        'Schedule up to 91 days within employment.',
      )
      const roster = choice(a.roster, shifts)
      ensure(
        !rows('roster').some(
          (r) => !r.cancelled && r.employee === emp.id && r.start <= end && r.end >= start,
        ),
        'Roster dates overlap.',
      )
      times(a.clockIn, a.clockOut, 0)
      return add(
        'roster',
        {
          employee: emp.id,
          start,
          end,
          roster,
          clockIn: a.clockIn,
          clockOut: a.clockOut,
          site: required(a.site),
        },
        'ROT',
      )
    },
  ],
  'Cancel roster': [
    people,
    ({ find, day, a }) => {
      const r = find('roster')
      ensure(!r.cancelled)
      return Object.assign(r, { cancelled: day, reason: required(a.note) })
    },
  ],
  'Request staff leave': [
    ['Employee', 'HR'],
    ({ a, find, add, rows, u, db }) => {
      if (u.role === 'Employee')
        ensure(
          rows('staff').some(
            (s) => s.employee === a.employee && s.login === u.id && s.active && s.role === 'Employee',
          ),
          'This leave request must be your own.',
        )
      const emp = find('employee', a.employee),
        start = date(a.start),
        end = date(a.end, start)
      ensure(
        onStaff(emp, start) &&
          onStaff(emp, end) &&
          days(start, end) <= 30 &&
          start.slice(0, 4) === end.slice(0, 4),
        'Use 1–31 calendar days within one year of employment.',
      )
      ensure(
        !rows('absence').some(
          (r) =>
            r.employee === emp.id &&
            ['Pending', 'Approved'].includes(r.status) &&
            r.start <= end &&
            r.end >= start,
        ),
        'Leave overlaps another request.',
      )
      for (let n = 0; n <= days(start, end); n++) {
        const shift = addDays(start, n)
        unlocked(db, emp.id, periodOf(shift))
        ensure(
          !rows('attendance').some((x) => x.employee === emp.id && x.shift === shift),
          'Attendance already marked. Check the request dates.',
        )
      }
      return add(
        'absence',
        {
          employee: emp.id,
          start,
          end,
          days: days(start, end) + 1,
          leaveType: choice(a.leaveType, leaveTypes),
          status: 'Pending',
          note: required(a.note),
        },
        'LV',
      )
    },
  ],
  'Review staff leave': [
    [],
    (ctx) => {
      const { db, a, find, day, u, add, rows } = ctx,
        r = find('absence')
      ensure(r.user !== u.id, 'A different manager must decide.')
      const status = choice(a.status, ['Approved', 'Rejected'])
      if (status === 'Approved') {
        const emp = find('employee', r.employee)
        ensure(onStaff(emp, r.end), 'Employee has exited.')
        const balance = leaveBalance(db, r.employee, r.start.slice(0, 4), r.leaveType, periodOf(r.start))
        ensure(balance === null || balance >= r.days, 'Insufficient leave balance.')
        for (let i = 0; i < r.days; i++) {
          const shift = addDays(r.start, i)
          unlocked(db, r.employee, periodOf(shift))
          ensure(
            !rows('attendance').some((x) => x.employee === r.employee && x.shift === shift),
            'Attendance already marked for a requested day.',
          )
          add(
            'attendance',
            {
              employee: r.employee,
              shift,
              status: r.leaveType === 'Unpaid' ? 'Unpaid' : 'Leave',
              hours: 0,
              regular: 0,
              commission: 0,
              request: r.id,
            },
            'ATT',
          )
        }
      }
      return review(r, u, day, status)
    },
  ],
  'Cancel staff leave': [
    [],
    ({ a, db, find, day, u }) => {
      const r = find('absence')
      ensure(['Approved', 'Pending'].includes(r.status))
      for (const x of records(db, 'attendance').filter((x) => x.request === r.id))
        unlocked(db, r.employee, periodOf(x.shift))
      db.ops = db.ops.filter((x) => x.kind !== 'attendance' || x.request !== r.id)
      return Object.assign(r, {
        status: 'Cancelled',
        reason: required(a.note),
        cancelled: day,
        cancelledBy: u.id,
      })
    },
  ],
}

// Shift dates refer to the start of the shift. Resolve early/late clock-ins across midnight.
export function attendanceIssues(db, m, today) {
  const logs = new Map(records(db, 'attendance').map((x) => [x.employee + '|' + x.shift, x]))
  const issues = []
  for (const plan of records(db, 'roster')) {
    if (plan.cancelled || periodOf(plan.start) > m || periodOf(plan.end) < m) continue
    for (let i = 0; i <= days(plan.start, plan.end); i++) {
      const shift = addDays(plan.start, i)
      if (periodOf(shift) !== m || shift > today) continue
      const row = logs.get(plan.employee + '|' + shift)
      const item = {
        shift,
        employee: plan.employee,
        site: plan.site,
        expected: plan.clockIn + '–' + plan.clockOut,
      }
      if (!row) {
        if (shift < today) issues.push({ ...item, status: 'Not marked' })
      } else if (row.status === 'Absent') issues.push({ ...item, status: 'Absent' })
      else if (row.start && row.end) {
        const deviation = ((clock(row.start) - clock(plan.clockIn) + 2160) % 1440) - 720
        const duration = (a, b) => (clock(b) - clock(a) + 1440) % 1440
        const early = Math.max(
          0,
          duration(plan.clockIn, plan.clockOut) - duration(row.start, row.end) - deviation,
        )
        if (deviation > 0 || early > 0)
          issues.push({
            ...item,
            status: row.status,
            actual: row.start + '–' + row.end,
            late: Math.max(0, deviation),
            early,
          })
      }
    }
  }
  return issues.sort((a, b) => b.shift.localeCompare(a.shift))
}
