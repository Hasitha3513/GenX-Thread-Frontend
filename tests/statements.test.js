import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, openBalance, seed, transact } from '../src/commerce/domain.js'
import { statement } from '../src/commerce/statements.js'

const manager = { id: 'admin', role: 'Manager' },
  accounts = { id: 'accounts', role: 'Accounts' },
  customer = { id: 'customer', role: 'Customer' },
  sales = { id: 'sales', role: 'Sales' }
function fixture() {
  let db = seed()
  const post = (type, a, day = 0, user = manager) => {
    const result = transact(db, user, { type, ...a }, dateKey(day))
    db = result.db
    return result.ref
  }
  const party = post('customer', { name: 'Ledger client', phone: '0770001111' })
  const p = db.products[0]
  const sale = (method) => post('Sale', { party, method, lines: [{ id: p.id, qty: 2, price: 4000 }] })
  return {
    post,
    party,
    p,
    sale,
    db: () => db,
    detail: (from = '', to = '9999', group = '') => statement(db, accounts, party, from, to, group),
  }
}
test('issued invoices reconcile with all customers and customer-specific running balances', () => {
  const { party, sale, post, db, detail } = fixture()
  sale('Cash')
  post('credit', { id: party, limit: 8000, days: 7, enabled: true })
  const ref = sale('On account')
  post('paySale', { id: ref, amount: 2000, method: 'Cash' }, 1, accounts)
  post('paySale', { id: ref, amount: 3000, method: 'Bank transfer' }, 2, accounts)
  const s = detail(dateKey(1), dateKey(1), 'Credit')
  assert.deepEqual([s.opening, s.debit, s.credit, s.closing], [8000, 0, 2000, 6000])
  assert.deepEqual(detail().activityTotals, {
    cash: 8000,
    credit: 8000,
    other: 0,
    cancelled: 0,
    adjustments: 0,
    received: 13000,
    refunded: 0,
  })
  assert.equal(s.receipts[0].method, 'Cash')
  assert.equal(s.receipts[0].terms, 'Credit')
  assert.equal(detail('', '9999', 'Cash').closing, 0)
  assert.deepEqual(
    detail().activity.map((x) => x.balance),
    [8000, 0, 8000, 6000, 3000],
  )
  const all = statement(db(), manager)
  const outstanding = (id) =>
    db()
      .docs.filter((d) => d.type === 'Sale' && (!id || d.party === id))
      .reduce((s, d) => s + openBalance(d), 0)
  assert.equal(all.closing, outstanding())
  for (const c of all.breakdown) assert.equal(c.closing, outstanding(c.id))
})
test('returns and exchange settlements do not apply the same credit twice', () => {
  const { post, p, db, sale, detail } = fixture()
  const id = sale('Cash')
  const ret = post('return', { id, sku: p.id, reason: 'Test', qty: 1 }, 1)
  assert.equal(detail().returns[0].status, 'Pending')
  assert.equal(detail().activity.length, 2)
  post('resolve', { id: ret, approve: true, restock: true }, 2)
  assert.equal(detail(dateKey(2)).credit, 4000)
  assert.equal(detail(dateKey(2)).closing, 0)
  const replacement = db().products[1]
  const swap = post('return', { id, sku: p.id, reason: 'Exchange', qty: 1, exchange: replacement.id }, 3)
  post('resolve', { id: swap, approve: true, restock: true }, 3)
  assert.equal(detail().closing, 0)
  assert.equal(detail().receipts.at(-1).credit, replacement.price - 4000)
})
test('customer isolation, disabled access and manager changes', () => {
  const { post, db, party } = fixture()
  assert.throws(() => statement(db(), customer, party))
  assert.throws(() => statement(db(), customer))
  assert.throws(() => statement(db(), { id: 'agent', role: 'Agent' }, party))
  assert.ok(statement(db(), customer, 'customer').sales.every((d) => d.party === 'customer'))
  assert.throws(() => post('statementSettings', { days: 30 }, 0, accounts))
  post('statementSettings', { days: 30, accounts: true })
  assert.throws(() => statement(db(), customer, 'customer'))
  assert.throws(() => statement(db(), sales))
  assert.ok(statement(db(), accounts).sales.length)
  assert.ok(statement(db(), manager).sales.length)
})
test('a cancelled prepaid order unwinds on cancellation day and excludes unrelated transactions', () => {
  const { db, post, p } = fixture()
  const id = post(
    'checkout',
    {
      method: 'Card demo',
      name: 'Nimal',
      phone: '0770000011',
      delivery: 'Pickup',
      lines: [{ id: p.id, qty: 1, price: p.price }],
    },
    0,
    customer,
  )
  post('entry', { note: id, direction: 'Income', method: 'Cash', amount: 100, category: 'Testing' })
  post('cancelOrder', { id }, 1, customer)
  const rows = statement(db(), customer, 'customer').activity.filter((r) => r.invoice === id)
  assert.deepEqual(
    rows.map((x) => x.kind),
    ['Invoice', 'Receipt', 'Cancellation', 'Cancellation refund'],
  )
  assert.equal(rows.at(-1).date, dateKey(1))
  assert.equal(
    rows.reduce((s, r) => s + r.debit - r.credit, 0),
    0,
  )
})
test('a held cheque leaves the balance open until clearance', () => {
  const { party, post, detail, sale, db } = fixture()
  post('credit', { id: party, limit: 8000, days: 7, enabled: true })
  const id = sale('On account')
  post('paySale', { id, method: 'Cheque', amount: 8000, bank: 'Demo', chequeNo: '777777', due: dateKey() })
  assert.equal(detail().closing, 8000)
  assert.equal(detail().receipts.length, 0)
  const cheque = db().cheques.find((c) => c.doc === id)
  post('cheque', { id: cheque.id, status: 'Deposited' })
  assert.equal(detail().closing, 8000)
  post('cheque', { id: cheque.id, status: 'Cleared' })
  assert.equal(detail().closing, 0)
  assert.equal(detail().receipts[0].method, 'Cheque')
})

test('admin changes online methods, counter terms and invoice receipts independently', () => {
  const { db, post, p, party, sale } = fixture()
  const config = {
    online: ['Pay on pickup', 'Pay on delivery'],
    counter: ['On account', 'Cash'],
    receipts: ['Bank transfer'],
    checkCounterCredit: true,
  }
  assert.throws(() => post('tenderSettings', config, 0, accounts))
  assert.throws(
    () => post('tenderSettings', { ...config, online: ['Credit', 'Pay on pickup'] }),
    /non-credit/,
  )
  assert.throws(() => post('tenderSettings', { ...config, receipts: ['Cheque'] }), /direct receipt/)
  post('tenderSettings', config)
  assert.throws(
    () =>
      post(
        'checkout',
        {
          method: 'Card demo',
          delivery: 'Pickup',
          name: 'Demo',
          phone: '0770001222',
          lines: [{ id: p.id, qty: 1, price: p.price }],
        },
        0,
        customer,
      ),
    /checkout method/,
  )
  assert.throws(() => sale('On account'), /Credit unavailable/)
  assert.throws(() => sale('Bank transfer'), /Invalid sale method/)
  post('credit', { id: party, limit: 8000, days: 7, enabled: true })
  const id = sale('On account')
  assert.equal(db().docs.find((d) => d.id === id).dueDate, dateKey(7))
  assert.throws(() => sale('On account'), /limit/)
  assert.throws(() => post('paySale', { id, amount: 1000, method: 'Cash' }), /payment method/)
  post('paySale', { id, amount: 8000, method: 'Bank transfer' })
  assert.equal(statement(db(), accounts, party).closing, 0)
})

test('cancellation mirrors mixed receipts and never refunds the uncollected cheque', () => {
  const { post, db, p } = fixture()
  const id = post(
    'checkout',
    {
      method: 'Pay on delivery',
      delivery: 'Delivery',
      address: 'Sample',
      area: 'Colombo',
      name: 'Test',
      phone: '0770001111',
      lines: [{ id: p.id, qty: 1, price: p.price }],
    },
    0,
    customer,
  )
  post('paySale', { id, method: 'Cash', amount: 2000 }, 0, accounts)
  post('paySale', { id, method: 'Bank transfer', amount: 3000 }, 0, accounts)
  post(
    'paySale',
    { id, method: 'Cheque', amount: 5000, bank: 'Test Bank', chequeNo: '123456', due: dateKey(3) },
    0,
    accounts,
  )
  const before = statement(db(), customer, 'customer').closing
  post('cancelOrder', { id }, 1, customer)
  const s = statement(db(), customer, 'customer', dateKey(1))
  assert.equal(s.opening, before)
  assert.deepEqual(
    s.receipts.map((r) => [r.method, r.debit]),
    [
      ['Cash', 2000],
      ['Bank transfer', 3000],
    ],
  )
  assert.equal(s.activityTotals.refunded, 5000)
  assert.equal(s.activity[0].kind, 'Cancellation')
  assert.equal(db().cheques.find((c) => c.doc === id).status, 'Withdrawn')
  assert.equal(
    db()
      .cash.filter((c) => c.ref === id)
      .reduce((sum, c) => sum + c.amount, 0),
    0,
  )
  assert.equal(s.closing, before - p.price - db().settings.fee + 5000)
})
