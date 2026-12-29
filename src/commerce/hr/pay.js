import { records, ensure, required, amount, date, total, get } from '../suite/core.js'
export const people = ['HR'],
  peopleFinance = ['HR', 'Accounts']
export const defaults = {
  employeeEPF: 8,
  companyEPF: 12,
  etf: 3,
  divisor: 26,
  annual: 14,
  casual: 7,
  medical: 7,
  proration: 'Manual',
}
export const workers = (db) => records(db, 'employee')
export const employeeName = (db, id) => workers(db).find((x) => x.id === id)?.name || id
export const leaveTypes = ['Annual', 'Casual', 'Medical', 'Unpaid', 'Special paid']
export const payTypes = ['Bonus', 'Allowance', 'Incentive', 'Arrears', 'Deduction', 'APIT']
export const methods = ['Bank transfer', 'Cash', 'Cheque']
export function month(x) {
  date(required(x) + '-01')
  return x
}
export const periodOf = (d) => d.slice(0, 7)
export const endOf = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10)
export function unlocked(db, id, m) {
  month(m)
  ensure(
    (!db.closedThrough || m > periodOf(db.closedThrough)) &&
      !records(db, 'payroll').some((x) => x.employee === id && x.period === m),
    'Payroll or accounting period is locked.',
  )
}
export function policy(db, m) {
  return (
    records(db, 'payPolicy')
      .filter((x) => x.from <= m)
      .sort((a, b) => b.from.localeCompare(a.from))[0] || defaults
  )
}
export const terms = (db, id, m) =>
  records(db, 'employment')
    .filter((x) => x.employee === id && x.from <= m)
    .sort((a, b) => b.from.localeCompare(a.from))[0]
export const onStaff = (p, d) => (!p.joined || p.joined <= d) && (!p.exit || p.exit >= d)
export const inPeriod = (p, m) => (!p.joined || periodOf(p.joined) <= m) && (!p.exit || periodOf(p.exit) >= m)
export function debtBalance(db, loan) {
  return (
    loan.amount -
    total(records(db, 'payroll'), (p) => p.recoveries?.find((r) => r.loan === loan.id)?.amount || 0)
  )
}
export const payItems = (db, id, m) =>
  records(db, 'payItem').filter((r) => r.employee === id && r.period === m && !r.cancelled)
export function estimate(db, id, period) {
  const p = get(workers(db), id),
    t = terms(db, id, period)
  const logs = records(db, 'attendance').filter((r) => r.employee === id && r.shift.startsWith(period))
  const days =
    logs.filter((x) => x.status === 'Present').length + logs.filter((x) => x.status === 'Half day').length / 2
  const leave = logs.filter((x) => x.status === 'Leave').length
  const commission = total(logs, 'commission')
  const overtime = Math.round(total(logs, 'hours') * (t?.rate ?? p.rate))
  // Legacy slips and their approval fingerprints must remain readable.
  if (!t) return { base: p.salary, days, leave, overtime, commission, net: p.salary + overtime + commission }
  const rates = policy(db, period)
  const half = logs.filter((x) => x.status === 'Half day').length
  const unpaid = logs.filter((x) => ['Unpaid', 'Absent'].includes(x.status)).length + half / 2
  const regular = total(logs, 'regular')
  const calendarDays = Number(endOf(period).slice(-2))
  const firstDay = periodOf(p.joined || '') === period ? Number(p.joined.slice(-2)) : 1
  const lastDay = periodOf(p.exit || '') === period ? Number(p.exit.slice(-2)) : calendarDays
  const coveredDays = Math.max(0, lastDay - firstDay + 1)
  const proration = rates.proration || defaults.proration
  const factor = proration === 'Calendar days' ? coveredDays / calendarDays : 1
  const fixed = Math.round(factor * t.allowance)
  const base =
    t.basis === 'Monthly'
      ? Math.max(0, Math.round(factor * t.salary) - Math.round((t.salary * unpaid) / rates.divisor))
      : t.basis === 'Daily'
        ? Math.round((days + leave) * t.salary)
        : Math.round((regular + leave * t.standard) * t.salary)
  const rows = payItems(db, id, period)
  const byType = (k) =>
    total(
      rows.filter((x) => x.component === k),
      'amount',
    )
  const bonus = byType('Bonus'),
    incentive = byType('Incentive'),
    arrears = byType('Arrears'),
    allowance = fixed + byType('Allowance')
  const gross = base + overtime + commission + bonus + incentive + arrears + allowance
  const epfBase =
    base +
    fixed +
    commission +
    total(
      rows.filter((x) => x.epf),
      'amount',
    )
  const etfBase =
    base +
    fixed +
    commission +
    total(
      rows.filter((x) => x.etf),
      'amount',
    )
  const staffEPF = Math.round((epfBase * rates.employeeEPF) / 100)
  const employerEPF = Math.round((epfBase * rates.companyEPF) / 100)
  const employerETF = Math.round((etfBase * rates.etf) / 100)
  const apit = byType('APIT'),
    deduction = byType('Deduction')
  const recoveries = records(db, 'staffLoan')
    .filter((l) => l.employee === id && l.start <= period)
    .map((l) => ({ loan: l.id, amount: Math.min(debtBalance(db, l), l.installment) }))
    .filter((x) => x.amount > 0)
  const recovery = total(recoveries, 'amount')
  const net = gross - staffEPF - apit - deduction - recovery
  const cost = gross + employerEPF + employerETF
  return {
    hr: true,
    termsId: t.id,
    calendarDays,
    coveredDays,
    proration,
    policyId: rates.id || 'Default',
    name: p.name,
    code: p.code,
    department: t.department,
    title: t.title,
    epfNo: p.epfNo || '',
    basis: t.basis,
    rate: t.salary,
    base,
    days,
    leave,
    regular,
    unpaid,
    overtime,
    commission,
    bonus,
    allowance,
    incentive,
    arrears,
    gross,
    epfBase,
    etfBase,
    staffEPF,
    employerEPF,
    employerETF,
    apit,
    deduction,
    recoveries,
    recovery,
    net,
    cost,
    entries: rows.map((x) => x.id),
    attendance: logs.map((x) => [x.id, x.revision || 0]),
    exit: p.exit || '',
    bank: p.bank || '',
    account: p.account || '',
  }
}
export const dues = (p) => ({
  EPF: p.staffEPF + p.employerEPF,
  ETF: p.employerETF,
  APIT: p.apit,
  'Other deductions': p.deduction,
})
export function dueRows(db, m, type) {
  return records(db, 'payroll').filter(
    (x) =>
      x.hr &&
      x.period === m &&
      dues(x)[type] > 0 &&
      !records(db, 'remittance').some((r) => r.fund === type && r.payments.includes(x.id)),
  )
}
export function payrollExtra(p) {
  return p.hr ? p.cost - p.net : 0
}
