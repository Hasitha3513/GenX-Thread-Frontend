import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile } from '../src/commerce/domain.js'
import { records } from '../src/commerce/suite/core.js'
import { estimate, debtBalance, dues, dueRows } from '../src/commerce/hr/pay.js'
import { leaveBalance, times } from '../src/commerce/hr/people.js'
import { profit } from '../src/commerce/profit.js'
import { ledger } from '../src/commerce/books.js'
const today = '2026-12-29',
  period = '2026-12'
const hire = {
  name: 'Test Employee',
  code: 'LAB-01',
  title: 'Fitter',
  site: 'Yard',
  department: 'Operations',
  contract: 'Permanent',
  basis: 'Monthly',
  joined: '2026-10-01',
  from: '2026-10',
  salary: 100000,
  rate: 500,
  standard: 8,
  allowance: 5000,
  roster: 'Day',
  note: 'Demo',
}
function setup(extra = {}) {
  let db = seed()
  const op = (op, a, id = 'admin') => {
    const r = transact(db, { id, role: profile[id].role }, { ...a, type: 'operation', op }, today)
    db = r.db
    return r.ref
  }
  const employee = op('Save employment', { ...hire, ...extra }, 'hr')
  const prep = () =>
    op('Prepare payroll run', { period, employees: [employee], confirm: 'on', note: 'checked' }, 'accounts')
  const mark = (shift, data = {}) =>
    op(
      'Mark shift',
      { employee, shift, status: 'Present', start: '08:00', end: '18:00', pause: 60, ...data },
      'hr',
    )
  const calc = () => estimate(db, employee, period)
  return {
    get db() {
      return db
    },
    op,
    employee,
    prep,
    mark,
    calc,
  }
}
test('Monthly pay, EPF/ETF, recoveries, independent review, payment and liability settlement', () => {
  const s = setup(),
    { employee, op } = s
  s.mark(today, { commission: 1000 })
  for (const [component, amount] of [
    ['Bonus', 4000],
    ['APIT', 1500],
    ['Deduction', 300],
  ])
    op('Add pay item', { component, amount, employee, period, note: 'Reviewed' }, 'accounts')
  const advance = {
    employee,
    start: period,
    amount: 12000,
    installment: 5000,
    method: 'Cash',
    reference: 'TX-001',
    purpose: 'Salary advance',
    note: 'Approved',
  }
  assert.throws(() => op('Issue staff advance', advance, 'hr'))
  const before = profit(s.db, today, today).net
  op('Issue staff advance', advance)
  const pay = s.calc()
  assert.deepEqual(
    [pay.base, pay.gross, pay.staffEPF, pay.employerEPF, pay.employerETF, pay.net, pay.cost],
    [100000, 110500, 8480, 12720, 3180, 95220, 126400],
  )
  const run = s.prep()
  assert.throws(() => op('Record salary batch', { id: run, method: 'Cash', reference: 'SAL-A' }))
  assert.throws(() => op('Review payroll run', { id: run, status: 'Approved', note: 'ok' }, 'accounts'))
  op('Review payroll run', { id: run, status: 'Approved', note: 'ok' })
  const data = { id: run, method: 'Bank transfer', reference: 'TRANSFER1' }
  op('Record salary batch', data)
  assert.throws(() => op('Record salary batch', { ...data, reference: 'other' }))
  assert.throws(() => s.mark('2026-12-27'))
  assert.equal(debtBalance(s.db, records(s.db, 'staffLoan')[0]), 7000)
  assert.equal(before - profit(s.db, today, today).net, pay.cost)
  for (const [fund, amount] of Object.entries(dues(pay))) {
    const payments = dueRows(s.db, period, fund).map((x) => x.id)
    const data = { fund, amount, payments, period, note: 'Sample', reference: 'R-' + fund }
    op('Record remittance', data)
    assert.throws(() => op('Record remittance', data))
  }
  const balance = ledger(s.db).reduce(
    (v, r) => v + (+(r.credit === 'Payroll payable') - (r.debit === 'Payroll payable')) * r.amount,
    0,
  )
  assert.equal(balance, 0)
  assert.equal(before - profit(s.db, today, today).net, pay.cost)
})
test('Overnight hours, daily labour, duplicate prevention and atomic crew attendance', () => {
  const s = setup({ basis: 'Daily', salary: 2000, allowance: 0 })
  assert.equal(times('20:00', '06:00', 60), 9)
  s.mark(today)
  assert.equal(s.calc().gross, 2500)
  assert.throws(() => s.mark(today))
  assert.throws(() => s.op('Save employment', hire))
  const id = s.op('Save employment', { ...hire, code: 'LAB-02', basis: 'Hourly', salary: 250, allowance: 0 })
  const crew = {
    ids: [id, s.employee],
    status: 'Present',
    start: '20:00',
    end: '06:00',
    pause: 60,
    shift: today,
  }
  assert.throws(() => s.op('Mark crew', crew))
  assert.equal(records(s.db, 'attendance').length, 1)
  s.op('Mark crew', { ...crew, shift: '2026-12-23' })
  assert.equal(estimate(s.db, id, period).gross, 2500)
})
test('Approved leave blocks conflicting time, refusal and cancellation restore balances', () => {
  const s = setup()
  const data = {
    employee: s.employee,
    start: '2026-12-10',
    end: '2026-12-12',
    leaveType: 'Annual',
    note: 'Trip',
  }
  const id = s.op('Request staff leave', data, 'hr')
  assert.throws(() => s.op('Request staff leave', data))
  assert.throws(s.prep)
  s.op('Review staff leave', { id, status: 'Approved' })
  assert.equal(leaveBalance(s.db, s.employee, '2026', 'Annual'), 11)
  assert.throws(() => s.mark(data.start))
  s.op('Cancel staff leave', { id, note: 'Rescheduled' })
  assert.equal(leaveBalance(s.db, s.employee, '2026', 'Annual'), 14)
  s.mark(data.start)
})
test('Stale payroll is rejected when paid components change and new policy has effective dates', () => {
  const s = setup(),
    run = s.prep()
  const policy = {
    from: period,
    employeeEPF: 9,
    companyEPF: 13,
    etf: 3,
    divisor: 26,
    annual: 15,
    casual: 7,
    medical: 7,
    note: 'reviewed',
  }
  assert.throws(() => s.op('Save payroll policy', { ...policy, employeeEPF: 6 }))
  s.op('Save payroll policy', policy)
  assert.equal(s.calc().staffEPF, 9450)
  assert.equal(estimate(s.db, s.employee, '2026-11').staffEPF, 8400)
  assert.throws(() => s.op('Review payroll run', { id: run, status: 'Approved', note: 'ok' }))
})
