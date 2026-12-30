import { it, expect } from 'vitest'
import {
  begin,
  change,
  history,
  invoiceView,
  subscription,
  type Book,
} from '../src/domain/rules/subscription'
import {
  statement,
  portfolio,
  filterBills,
  scenario,
  subscriptionAlerts,
} from '../src/domain/rules/reconciliation'

const day = '2028-02-01'
const user = { id: 'accounts', role: 'Accounts' }
const manager = { id: 'admin', role: 'Manager' }
const seed = change(
  begin(day),
  manager,
  'HQ',
  { type: 'payer', enabled: true, expires: '2028-04-01', limit: 2000000 },
  day,
)
const now = '2028-03-07'
const book = history(seed, now)
const feb = 'GX-HMTP-202802'
const jan = 'GX-HMTP-202801'
function pay(b: Book, id: string, ref: string, amount = 500000, timeout = false) {
  return change(b, user, 'HQ', { type: 'pay', id, ref, amount, timeout }, now)
}
it('accepts synthetic references once across periods, failures, whitespace and case', () => {
  const pending = pay(book, jan, ' test_41-a ', 20000, true)
  expect(pending.bills[1]?.payments[0]?.ref).toBe('TEST_41-A')
  const failed = change(
    pending,
    user,
    'HQ',
    { type: 'resolve', ref: 'TEST_41-A', id: jan, success: false },
    now,
  )
  for (const b of [failed, pending, pay(book, jan, 'TEST_41-a')]) {
    expect(() => pay(b, feb, 'test_41-A')).toThrow(/already used/)
  }
  for (const bad of ['', '  ', 'A B', '--', 'C'.repeat(65), '=1+2', '?', 'ß'])
    expect(() => pay(book, jan, bad)).toThrow(/reference/)
  const legacy = JSON.parse(JSON.stringify(pay(book, jan, 'test_41-a')))
  legacy.bills[1].payments[0].ref = 'test_41-a'
  expect(() => pay(subscription.parse(legacy), feb, 'TEST_41-A')).toThrow(/already used/)
  expect(JSON.stringify(invoiceView(pending, jan, new Date(now)))).not.toContain('TEST_41-A')
})
it('does not skip gaps in arrears or apply pending money, and bridges once on confirmation', () => {
  const latestPaid = pay(book, feb, 'NEW-1')
  const mixed = pay(pay(latestPaid, jan, 'PART', 100000), jan, 'CHECK', 400000, true)
  expect(portfolio(mixed, now)).toMatchObject({
    settledThrough: '2027-12',
    firstGap: jan,
    laterPaid: 1,
    applied: 1600000,
    outstanding: 400000,
    available: 0,
    pending: 400000,
    overdue: 400000,
    closes: '2028-03-31',
    due: '2028-04-07',
  })
  const resolved = change(mixed, user, 'HQ', { type: 'resolve', id: jan, ref: 'CHECK', success: true }, now)
  expect(portfolio(resolved, now)).toMatchObject({
    settledThrough: '2028-02',
    firstGap: null,
    laterPaid: 0,
    outstanding: 0,
  })
  expect(resolved.payer).toEqual(book.payer)
  expect(subscriptionAlerts(resolved, now)).toEqual([])
  expect(
    subscriptionAlerts(resolved, '2028-03-25')
      .map((x) => x.title)
      .join(),
  ).toMatch(/expires/)
  expect(
    subscriptionAlerts(resolved, '2028-04-01')
      .map((x) => x.title)
      .join(),
  ).toMatch(/expired/)
})
it('filters case-insensitive references and independent status flags, keeps totals and ledger reconciled', () => {
  const mixed = pay(pay(book, jan, 'part', 100000), jan, 'retry', 200000, true)
  expect(portfolio(mixed, now)).toMatchObject({
    available: 500000,
    outstanding: 900000,
    overdue: 400000,
    pending: 200000,
  })
  expect(filterBills(mixed, now, 'REtry', 'overdue').map((b) => b.id)).toEqual([jan])
  expect(filterBills(mixed, now, '', 'payable').map((b) => b.id)).toEqual([feb])
  expect(filterBills(mixed, now, '', 'checking').map((b) => b.id)).toEqual([jan])
  expect(filterBills(mixed, now, '2028', 'paid')).toHaveLength(0)
  const rows = statement(filterBills(mixed, now, 'part', 'all'), now)
  expect(rows).toHaveLength(2)
  expect(rows[1]).toEqual([
    jan,
    '2028-01',
    '2028-02-07',
    'Checking payment',
    '5000.00',
    '1000.00',
    '4000.00',
    '4000.00',
    '2000.00',
    '0.00',
  ])
  expect(JSON.stringify(rows)).not.toMatch(/PART|RETRY|accounts/)
})
it('forecasts leap month, same-day and last-day terms without accepting an HR quote or charging twice', () => {
  const before = JSON.stringify(seed)
  const s = scenario(seed, day, { day: '2028-02-15', seats: 7, reports: true })
  expect(s).toMatchObject({
    nextPeriod: '2028-03',
    next: 850000,
    current: 500000 + 103448 + 77586,
    days: 15,
    exceedsLimit: false,
  })
  expect(scenario(seed, day, { day, seats: 7, reports: true }).current).toBe(850000)
  expect(scenario(seed, day, { day: '2028-02-29', seats: 21, reports: false })).toMatchObject({
    days: 1,
    exceedsLimit: true,
  })
  expect(scenario(seed, day, { day, seats: 5, reports: false }).current).toBe(500000)
  expect(JSON.stringify(seed)).toBe(before)
  for (const invalid of [4, 6.5, 10001, NaN])
    expect(() => scenario(seed, day, { day, seats: invalid, reports: false })).toThrow()
  for (const invalid of ['2028-01-31', '2028-02-30', '2028-03-01'])
    expect(() => scenario(seed, '2028-02-02', { day: invalid, seats: 5, reports: false })).toThrow()
})
