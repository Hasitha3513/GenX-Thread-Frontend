import { amount, choice, get, required, records, total, date, ensure, finance } from '../suite/core.js'
import {
  month,
  terms,
  unlocked,
  inPeriod,
  methods,
  peopleFinance,
  payTypes,
  dueRows,
  dues,
  periodOf,
  estimate,
} from './pay.js'
export const rate = (x, min) => {
  ensure(x !== '' && Number.isFinite(+x) && +x >= min && +x <= 100, 'Check the contribution rate.')
  return +x
}
export function reference(db, value) {
  const ref = required(value).toUpperCase()
  ensure(
    !db.ops.some(
      (x) => ['payroll', 'remittance', 'staffLoan', 'salaryRun'].includes(x.kind) && x.reference === ref,
    ),
    'Payment reference already used.',
  )
  return ref
}
export function validateRun(db, employee, period, day) {
  const p = get(records(db, 'employee'), employee)
  unlocked(db, employee, period)
  ensure(inPeriod(p, period) && period <= periodOf(day), 'Outside the employment or payroll period.')
  if (p.code) ensure(terms(db, employee, period), 'No employment terms for this month.')
  ensure(
    !records(db, 'absence').some(
      (x) =>
        x.employee === employee &&
        x.status === 'Pending' &&
        periodOf(x.start) <= period &&
        periodOf(x.end) >= period,
    ),
    'Decide pending leave before payroll.',
  )
  ensure(
    !records(db, 'payroll').some((x) => x.employee === employee && x.period > period),
    'Process payroll in chronological order.',
  )
}
export const payrollActions = {
  'Save payroll policy': [
    [],
    ({ a, rows, add, db }) => {
      const from = month(a.from)
      ensure(
        !rows('payroll').some((x) => x.period >= from) &&
          (!db.closedThrough || from > periodOf(db.closedThrough)),
        'Choose a period after all salary payments and closed accounts.',
      )
      return add(
        'payPolicy',
        {
          from,
          employeeEPF: rate(a.employeeEPF, 8),
          companyEPF: rate(a.companyEPF, 12),
          etf: rate(a.etf, 3),
          proration: choice(a.proration || 'Manual', ['Manual', 'Calendar days']),
          divisor: amount(a.divisor, 1, 31),
          annual: amount(a.annual, 0, 366),
          casual: amount(a.casual, 0, 366),
          medical: amount(a.medical, 0, 366),
          note: required(a.note),
        },
        'POL',
      )
    },
  ],
  'Add pay item': [
    peopleFinance,
    ({ db, a, add, find }) => {
      const p = find('employee', a.employee),
        period = month(a.period),
        component = choice(a.component, payTypes)
      unlocked(db, p.id, period)
      ensure(
        inPeriod(p, period) && terms(db, p.id, period),
        'Check employment terms for this employee and period.',
      )
      const eligible = !['APIT', 'Deduction'].includes(component)
      return add(
        'payItem',
        {
          period,
          employee: p.id,
          component,
          amount: amount(a.amount),
          epf: eligible && a.epf === 'Include',
          etf: eligible && a.etf === 'Include',
          note: required(a.note),
        },
        'PAY',
      )
    },
  ],
  'Cancel pay item': [
    finance,
    ({ a, db, find, u, day }) => {
      const x = find('payItem')
      unlocked(db, x.employee, x.period)
      ensure(!x.cancelled)
      return Object.assign(x, { cancelled: day, cancelledBy: u.id, reason: required(a.note) })
    },
  ],
  'Issue staff advance': [
    [],
    ({ db, a, add, find, cash, day }) => {
      const employee = find('employee', a.employee),
        start = month(a.start)
      ensure(
        start >= periodOf(day) && terms(db, employee.id, start) && inPeriod(employee, start),
        'Choose an active employee with current or future recovery terms.',
      )
      unlocked(db, employee.id, start)
      const value = amount(a.amount)
      const r = add(
        'staffLoan',
        {
          employee: employee.id,
          start,
          amount: value,
          installment: amount(a.installment, 1, value),
          purpose: choice(a.purpose, ['Salary advance', 'Staff loan']),
          method: choice(a.method, methods),
          reference: reference(db, a.reference),
          note: required(a.note),
        },
        'ADV',
      )
      cash(-value, 'Staff advance', r.id, r.method, r.purpose + ' · ' + r.employee)
      return r
    },
  ],
  'Prepare payroll run': [
    finance,
    ({ a, execute, add, db, day }) => {
      const period = month(a.period),
        employees = a.employees
      ensure(
        Array.isArray(employees) && employees.length && employees.length === new Set(employees).size,
        'Choose employees once.',
      )
      ensure(a.confirm === 'on', 'Check pay, tax and contribution bases before preparing.')
      const note = required(a.note)
      const slips = employees.map((employee) => {
        validateRun(db, employee, period, day)
        const pay = estimate(db, employee, period)
        ensure(pay.hr && pay.net > 0, 'Check HR profile, attendance and net pay.')
        return execute({
          type: 'operation',
          op: 'Prepare payslip',
          employee,
          period,
          note,
          additions: 0,
          deductions: 0,
          confirmed: true,
        })
      })
      return add('payRun', { slips, period, note }, 'RUN')
    },
  ],
  'Review payroll run': [
    [],
    ({ a, find, execute, add }) => {
      const run = find('payRun'),
        status = choice(a.status, ['Approved', 'Rejected'])
      ensure(
        run.slips.every((id) => find('slip', id).status === 'Pending'),
        'Review the remaining individual slips.',
      )
      for (const id of run.slips) execute({ type: 'operation', op: 'Review payslip', id, status })
      return add('runReview', { run: run.id, status, note: required(a.note) }, 'CHK')
    },
  ],
  'Record salary batch': [
    [],
    ({ a, find, execute, db, add }) => {
      const run = find('payRun'),
        method = choice(a.method, methods),
        ref = reference(db, a.reference)

      const payments = run.slips.map((id) => {
        const slip = find('slip', id)
        ensure(slip.status === 'Approved', 'Only a fully approved, unpaid run can be paid together.')
        return execute({
          type: 'operation',
          op: 'Pay salary',
          employee: slip.employee,
          period: slip.period,
          slip: id,
          method,
          reference: ref + '-' + id,
        })
      })
      return add('salaryRun', { run: run.id, reference: ref, method, payments }, 'BANK')
    },
  ],
  'Record remittance': [
    [],
    ({ a, add, db, cash, day }) => {
      const period = month(a.period),
        fund = choice(a.fund, ['EPF', 'ETF', 'APIT', 'Other deductions'])
      const due = dueRows(db, period, fund),
        value = total(due, (p) => dues(p)[fund])
      ensure(
        value > 0 &&
          value === +a.amount &&
          JSON.stringify(due.map((p) => p.id)) === JSON.stringify(a.payments),
        'Recheck the unpaid balance.',
      )
      const x = add(
        'remittance',
        {
          period,
          fund,
          amount: value,
          payments: due.map((p) => p.id),
          reference: reference(db, a.reference),
          note: required(a.note),
        },
        'REM',
      )
      cash(-value, 'Payroll remittance', x.id, 'Bank transfer', fund + ' · ' + period)
      return x
    },
  ],
}
