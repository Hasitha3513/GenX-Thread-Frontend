import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, transact, seed, summary } from '../src/commerce/domain.js'
import { ledger, trial } from '../src/commerce/books.js'
import { pettyBalance } from '../src/commerce/petty.js'
import { profit } from '../src/commerce/profit.js'
const admin = { id: 'admin', role: 'Manager' },
  accounts = { id: 'accounts', role: 'Accounts' }
function setup() {
  let db = seed()
  const run = (a, user = admin, offset = 0) => {
    const result = transact(db, user, a, dateKey(offset))
    db = result.db
    return result.ref
  }
  const voucher = (kind, amount, user = admin, data = {}) =>
    run({ type: 'petty', kind, amount, note: 'Sample', ...data }, user)
  const spend = (value, receipt, user = accounts) =>
    voucher('Expense', value, user, { receipt, category: 'Courier', payee: 'City' })
  const config = (options, user) =>
    run(
      {
        type: 'pettySettings',
        ...db.pettyPolicy,
        categories: db.pettyPolicy.categories.join(','),
        ...options,
      },
      user,
    )
  const fund = () => pettyBalance(db)
  const net = () => profit(db, dateKey(), dateKey()).net
  const flows = () => summary(db).net
  const book = () => {
    const t = trial(ledger(db)).find((x) => x.name === 'Petty cash')
    return t ? t.dr - t.cr : 0
  }
  return { db: () => db, run, voucher, spend, config, fund, net, flows, book }
}
test('internal funding and returns leave cash flow and P&L intact, expenses post just once', () => {
  const { db, voucher, spend, flows, net, book, fund, run } = setup()
  const n = net(),
    c = flows()
  const top = voucher('Top-up', 20000)
  voucher('Return', 5000)
  assert.equal(book(), 15000)
  assert.equal(flows(), c)
  assert.equal(net(), n)
  const id = spend(2300, 'A101')
  assert.equal(book(), 12700)
  assert.equal(book(), fund())
  assert.equal(net(), n - 2300)
  assert.equal(flows(), c - 2300)
  const reverse = (id) => run({ type: 'pettyReverse', id, reason: 'Wrong payment' })
  assert.throws(() => reverse(top), /Insufficient/)
  reverse(id)
  assert.equal(book(), 15000)
  assert.equal(net(), n)
  assert.equal(flows(), c)
  assert.equal(db().vouchers.find((v) => v.id === id).status, 'Posted')
  assert.throws(() => reverse(id), /cannot be reversed/)
})
test('approval checks available cash on the posting date and cannot be replayed', () => {
  const { db, run, voucher, spend, book, fund } = setup()
  voucher('Top-up', 10000)
  const id = spend(7500, 'A')
  const act = { type: 'pettyReview', id, approve: true }
  assert.equal(fund(), 10000)
  assert.equal(db().vouchers[0].status, 'Pending')
  assert.throws(() => run(act, accounts), /permitted/)
  voucher('Return', 3500)
  assert.throws(() => run(act), /Insufficient/)
  assert.equal(fund(), 6500)
  voucher('Top-up', 2000)
  run(act, admin, 1)
  assert.equal(book(), 1000)
  assert.equal(db().cash[0].date, dateKey(1))
  assert.throws(() => run(act, admin, 1), /pending expense/)
  assert.equal(db().cash.filter((c) => c.ref === id).length, 1)
})
test('rejection leaves money untouched, a counted variance never posts an expense', () => {
  const { db, run, voucher, spend, book, net } = setup()
  voucher('Top-up', 10000)
  const n = net(),
    id = spend(7500, 'A')
  assert.throws(() => run({ type: 'pettyReview', id, approve: false }), /reason/)
  run({ type: 'pettyReview', id, approve: false, reason: 'Incorrect category' })
  assert.throws(() => voucher('Count', 9999, accounts, { expected: 9980 }), /Count again/)
  voucher('Count', 9999, accounts, { expected: 10000 })
  assert.equal(db().vouchers[0].variance, -1)
  assert.equal(book(), 10000)
  assert.equal(n, net())
})
test('only manager configures limits, posting, categories and independent approvals', () => {
  const { voucher, spend, config, db } = setup()
  assert.throws(() => config({ limit: 1 }, accounts), /permitted/)
  assert.throws(() => config({ categories: 'Courier, courier' }), /distinct/)
  assert.throws(() => voucher('Top-up', 100, accounts), /operator/)
  assert.throws(() => voucher('Top-up', 50001), /float limit/)
  assert.throws(() => voucher('Top-up', 10, { id: 'sales', role: 'Sales' }), /permitted/)
  config({ transfers: true, approval: 0 })
  voucher('Top-up', 20000, accounts)
  assert.throws(() => config({ limit: 15000 }), /excess/)
  assert.throws(() => spend(123, ''), /receipt/)
  assert.throws(() => spend(10100, 'too much', admin), /limit/)
  spend(123, 'A')
  assert.equal(db().vouchers[0].status, 'Pending')
  assert.throws(() => spend(123, 'a'), /already/)
  config({ accounts: false })
  assert.throws(() => spend(20, 'B'), /operator/)
  config({ active: false })
  assert.throws(() => voucher('Return', 100), /paused/)
})
test('unrelated manual cash entries cannot impersonate petty cash', () => {
  const { run } = setup()
  assert.throws(
    () =>
      run({
        type: 'entry',
        direction: 'Expense',
        category: 'Other',
        method: 'Petty cash',
        amount: 15,
        note: 'Sample',
      }),
    /voucher/,
  )
})
