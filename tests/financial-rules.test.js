import test from 'node:test'
import assert from 'node:assert/strict'
import { bill, lineShare } from '../src/commerce/billing.js'
import { journalImpact } from '../src/commerce/books.js'
import { estimate } from '../src/commerce/hr/pay.js'
import { basicEarnings } from '../src/domain/rules/earnings.js'

test('partial refunds conserve the discount and tax without billing the business levy', () => {
  const line = { qty: 3, price: 101 }
  const rules = [
    { kind: 'Both', enabled: true, rate: 18, base: 100 },
    { kind: 'Levy', enabled: true, rate: 2.5, base: 50 },
  ]
  const sale = bill([line], rules, false, 2)
  assert.equal(sale.tax, 54)
  assert.equal(sale.levy, 4)
  assert.equal(sale.grand, 355)
  assert.equal(bill([line], rules, true).levy, 0)
  const doc = { lines: [line], bill: sale }
  const shares = (amount) => [0, 1, 2].map((start) => lineShare(doc, line, amount, start, 1))
  assert.deepEqual(shares(sale.discount), [1, 0, 1])
  assert.deepEqual(shares(sale.tax), [18, 18, 18])
})

test('posted journal impact includes both date boundaries and reverses debit sign', () => {
  const entry = { status: 'Posted', credit: 'Other income', debit: 'Equipment', amount: 100 }
  const journals = [
    { ...entry, date: '2024-02-01' },
    { ...entry, date: '2024-02-29', debit: 'Operating expenses', credit: 'Equipment', amount: 70 },
    { ...entry, date: '2024-02-14', status: 'Pending' },
    { ...entry, date: '2024-03-01' },
  ]
  assert.equal(journalImpact({ journals }, '2024-02-01', '2024-02-29'), 30)
})

test('leap month proration rounds unpaid half days separately and preserves paid leave', () => {
  const terms = { salary: 2900, allowance: 290, standard: 8 }
  const earnings = (basis) =>
    basicEarnings(
      { joined: '2024-02-15', exit: '2024-02-28' },
      { ...terms, basis },
      '2024-02',
      { days: 1.5, leave: 1, regular: 12, unpaid: 0.5 },
      { divisor: 26, proration: 'Calendar days' },
    )
  assert.deepEqual(earnings('Monthly'), {
    calendarDays: 29,
    coveredDays: 14,
    proration: 'Calendar days',
    fixed: 140,
    base: 1344,
  })
  assert.equal(earnings('Daily').base, 7250)
  assert.equal(earnings('Hourly').base, 58000)
})

test('legacy payroll retains serialized approval fields without employment terms', () => {
  const ops = [
    { kind: 'employee', id: 'E', salary: 1000, rate: 15 },
    {
      kind: 'attendance',
      employee: 'E',
      shift: '2024-02-19',
      status: 'Half day',
      hours: 1.5,
      commission: 10,
    },
  ]
  assert.equal(
    JSON.stringify(estimate({ ops }, 'E', '2024-02')),
    '{"base":1000,"days":0.5,"leave":0,"overtime":23,"commission":10,"net":1033}',
  )
})
