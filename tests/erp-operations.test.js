import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile, dateKey, stock } from '../src/commerce/domain.js'
import { ledger } from '../src/commerce/books.js'
import { profit } from '../src/commerce/profit.js'
import { taxRegister } from '../src/commerce/billing.js'

const today = dateKey()
function setup() {
  let db = seed()
  const post = (a, id = 'admin', day = today) => {
    const result = transact(db, { id, role: profile[id].role }, a, day)
    db = result.db
    return result.ref
  }
  const op = (op, fields = {}, ...args) => post({ type: 'operation', op, ...fields }, ...args)
  const doc = (id) => db.docs.find((d) => d.id === id)
  const row = (id) => db.ops.find((r) => r.id === id)
  const order = (n = 5) =>
    post(
      {
        ...db.customers[0],
        type: 'checkout',
        lines: [{ id: db.products[0].id, qty: n, price: db.products[0].price }],
        delivery: 'Delivery',
        area: 'Colombo',
        method: 'Pay on delivery',
      },
      'customer',
    )
  return {
    get db() {
      return db
    },
    post,
    op,
    doc,
    row,
    order,
  }
}

test('T01b all new POs require independent matching including an attempted legacy override', () => {
  const s = setup(),
    sku = s.db.products[0].id
  for (const matching of [undefined, 'Legacy', 'Strict']) {
    const id = s.post(
      { type: 'Purchase', matching, party: s.db.suppliers[0].id, lines: [{ id: sku, qty: 10, price: 600 }] },
      'stock',
    )
    s.post({ type: 'order', id }, 'stock')
    s.post({ type: 'receive', id, receipt: { [sku]: 10 } }, 'stock')
    assert.equal(s.doc(id).matching, 'Strict')
    assert.throws(() => s.post({ type: 'payPO', id, amount: 3000, method: 'Cash' }, 'accounts'))
    assert.equal(ledger(s.db).filter((l) => l.ref === id && l.credit === 'Trade payables').length, 0)
  }
})

for (const finish of ['Deliver', 'Refuse'])
  test('T02 COD handover posts accepted units on the handover day and reconciles on ' + finish, () => {
    const s = setup(),
      p = s.db.products[0],
      initial = stock(p),
      day2 = dateKey(1)
    s.post({ type: 'taxRule', id: 'VAT', name: 'VAT', rate: 18, base: 100, enabled: true })
    const before = profit(s.db, today, day2)
    const id = s.order(),
      route = (step, data = {}, day = today) =>
        s.post({ type: 'route', id, step, note: 'signed', ...data }, 'admin', day)
    for (const step of ['Accept', 'Prepare', 'Dispatch']) route(step)
    route('Part', { qty: 4, sku: p.id })
    const posted = () => ledger(s.db).filter((x) => x.ref === id)
    assert.equal(posted().find((x) => x.credit === 'Sales').amount, p.price * 4)
    assert.equal(s.doc(id).paid, 0)
    assert.equal(profit(s.db, today, day2).revenue - before.revenue, 4 * p.price)
    assert.equal(taxRegister(s.db).find((r) => r.ref === id).amount, Math.round(4 * p.price * 0.18))
    assert.equal(stock(s.db.products[0]), initial - 5)
    assert.throws(() => route('Part', { qty: 4, sku: p.id }))
    if (finish === 'Deliver') {
      route('Dispatch', {}, day2)
      route('Deliver', { collected: s.doc(id).total }, day2)
    } else s.op('Close refused balance', { id, note: 'returned', serials: '' }, 'admin', day2)
    const d = s.doc(id),
      total = (k) =>
        posted()
          .filter((x) => x.credit === k)
          .reduce((n, x) => n + x.amount, 0)
    assert.equal(stock(s.db.products[0]), initial - d.lines[0].qty)
    assert.equal(total('Sales'), d.total - d.bill.tax)
    assert.equal(total('Inventory'), d.lines[0].issueCost)
    assert.equal(total('Output tax'), d.bill.tax)
    assert.equal(profit(s.db, today, day2).revenue - before.revenue, total('Sales'))
    assert.equal(
      taxRegister(s.db)
        .filter((r) => r.ref === id)
        .reduce((n, x) => n + x.amount, 0),
      d.bill.tax,
    )
  })
