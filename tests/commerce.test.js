import { reports } from '../src/commerce/erp/reports.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory, filterMatches } from '../src/catalogue.js'
import {
  dateKey,
  matchesDemo,
  profile,
  seed,
  transact,
  item,
  alerts,
  stock,
  sellable,
  openBalance,
  unitsLeft,
  summary,
  sum,
} from '../src/commerce/domain.js'

const role = (id) => ({ id, role: profile[id].role })
function setup() {
  let db = seed()
  const perform = (type, fields = {}, id = 'admin') => {
    const next = transact(db, role(id), { ...fields, type })
    db = next.db
    return next.ref
  }
  const sku = db.products[0].id
  const line = (qty = 1, id = sku) => ({ id, qty, price: item(db, id).price })
  const checkout = (overrides = {}) =>
    perform(
      'checkout',
      {
        lines: [line(2)],
        method: 'Card demo',
        name: 'Test customer',
        phone: '077 000 0000',
        delivery: 'Delivery',
        address: 'Test address',
        ...overrides,
      },
      'customer',
    )
  return {
    perform,
    checkout,
    sku,
    line,
    db: () => db,
    tyre: (id = sku) => item(db, id),
    doc: (id) => db.docs.find((x) => x.id === id),
    cash: () => summary(db).net,
  }
}
test('catalogue IDs, verification holds and initial ledger agree', () => {
  const db = seed()
  assert.deepEqual(
    db.products.map((p) => p.id),
    inventory.map((p) => p.id),
  )
  assert.equal(db.products.length, 126)
  assert.equal(db.products.filter((p) => !sellable(p)).length, 2)
  assert.ok(db.products.every((p) => p.shop >= 0 && p.depot >= 0))
  assert.equal(
    summary(db).net,
    sum(db.cash, (c) => c.amount),
  )
})
test('only known demo credentials match and operator permissions are enforced', () => {
  const { perform } = setup()
  for (const id of Object.keys(profile)) assert.equal(matchesDemo(id, 'Demo123'), true)
  assert.equal(matchesDemo('admin', ''), false)
  assert.equal(matchesDemo('__proto__', 'x'), false)
  for (const [user, type] of [
    ['customer', 'Sale'],
    ['sales', 'receive'],
    ['stock', 'entry'],
    ['customer', 'move'],
    ['stock', 'settings'],
    ['customer', 'resolve'],
  ]) {
    assert.throws(() => perform(type, {}, user), /permitted/)
  }
})
test('delivery, exact variant, order, stock and simulated cash are linked', () => {
  const { db, doc, tyre, checkout, cash } = setup()
  const before = cash(),
    p = tyre(),
    id = checkout()
  assert.equal(doc(id).total, p.price * 2 + db().settings.fee)
  assert.equal(cash() - before, doc(id).total)
  assert.equal(stock(tyre()), stock(p) - 2)
  assert.equal(doc(id).lines[0].id, p.id)
  assert.equal(doc(id).party, 'customer')
  assert.equal(doc(id).online, true)
  assert.equal(doc(id).status, 'Placed')
})
test('cancellation restores each warehouse once and reverses paid cash', () => {
  const { checkout, tyre, doc, cash, perform, line } = setup()
  const initial = tyre(),
    before = cash()
  const id = checkout({ lines: [line(initial.shop + 2)] })
  assert.equal(tyre().shop, 0)
  assert.equal(tyre().depot, initial.depot - 2)
  perform('cancelOrder', { id }, 'customer')
  assert.equal(doc(id).status, 'Cancelled')
  assert.equal(cash(), before)
  assert.deepEqual(tyre(), initial)
  assert.throws(() => perform('cancelOrder', { id }, 'customer'))
})
test('empty agreement identifiers cannot silently turn into a regular checkout', () => {
  const { db, checkout } = setup()
  const before = structuredClone(db())
  for (const key of ['deal', 'quote', 'bulk']) {
    assert.throws(() => checkout({ [key]: '' }), /Agreement unavailable/)
    assert.deepEqual(db(), before)
  }
  assert.ok(checkout())
})
test('checkout rejects duplicates, invalid quantities, inactive items, unavailable stock and stale prices', () => {
  const { db, line, checkout, tyre, perform } = setup()
  const state = db()
  for (const lines of [
    [line(), line()],
    [line(0)],
    [line(-1)],
    [line(1.2)],
    [line(222)],
    [{ ...line(), price: 1 }],
    [line(1, db().products.find((p) => p.verify).id)],
  ]) {
    assert.throws(() => checkout({ lines }))
    assert.deepEqual(db(), state)
  }
  perform('product', { ...tyre(), active: false })
  assert.throws(() => checkout())
})
test('failed second line leaves the first line and ledger unchanged', () => {
  const { db, perform, line } = setup()
  const before = structuredClone(db())
  assert.throws(
    () =>
      perform('Sale', { party: 'customer', method: 'Cash', lines: [line(), line(998, db().products[1].id)] }),
    /available/,
  )
  assert.deepEqual(db(), before)
})
test('pickup, staged fulfilment and partial receipts cannot overpay', () => {
  const { doc, perform, checkout, cash } = setup()
  const before = cash(),
    id = checkout({ delivery: 'Pickup', method: 'Pay on pickup' })
  assert.equal(doc(id).fee, 0)
  assert.equal(cash(), before)
  for (const status of ['Confirmed', 'Ready']) {
    perform('fulfil', { id }, 'sales')
    assert.equal(doc(id).status, status)
  }
  assert.throws(() => perform('fulfil', { id }), /before pickup/)
  perform('paySale', { id, amount: 10000, method: 'Cash' }, 'sales')
  assert.equal(openBalance(doc(id)), 266000)
  assert.throws(() => perform('fulfil', { id }), /before pickup/)
  assert.throws(() => perform('paySale', { id, amount: doc(id).total, method: 'Cash' }))
  perform('paySale', { id, amount: openBalance(doc(id)), method: 'Cash' })
  perform('fulfil', { id }, 'sales')
  assert.equal(doc(id).status, 'Completed')
  assert.throws(() => perform('fulfil', { id }))
  assert.throws(() => perform('void', { id }))
  assert.equal(cash() - before, doc(id).total)
  assert.equal(openBalance(doc(id)), 0)
})
test('a quotation holds its original prices, consumes stock only on conversion and converts once', () => {
  const { perform, doc, line, tyre } = setup()
  const p = tyre()
  const id = perform('Quote', { party: 'customer', lines: [line(3)], expiry: dateKey(14) }, 'sales')
  assert.deepEqual(tyre(), p)
  perform('product', { ...p, price: 999 })
  const invoice = perform('convert', { id, method: 'On account' }, 'sales')
  assert.equal(doc(invoice).source, id)
  assert.equal(doc(invoice).total, p.price * 3)
  assert.equal(stock(tyre()), stock(p) - 3)
  assert.equal(doc(id).invoice, invoice)
  assert.throws(() => perform('convert', { id }))
  assert.throws(() => perform('Quote', { party: 'customer', lines: [line()], expiry: dateKey(-1) }))
})
test('draft PO, partial receipt, balance and supplier cash settlement', () => {
  const { db, perform, tyre, sku, line, cash, doc } = setup()
  const before = cash(),
    old = tyre(),
    id = perform('Purchase', { party: db().suppliers[0].id, lines: [{ ...line(8), price: 85000 }] }, 'stock')
  assert.throws(() => perform('receive', { id, receipt: { [sku]: 3 } }))
  perform('order', { id }, 'stock')
  perform('receive', { id, receipt: { [sku]: 3 } }, 'stock')
  assert.equal(doc(id).status, 'Partial')
  assert.equal(tyre().depot, old.depot + 3)
  assert.throws(() => perform('receive', { id, receipt: { [sku]: 6 } }))
  assert.throws(() => perform('cancelPO', { id }))
  assert.throws(() => perform('payPO', { id, amount: 200, method: 'Cash' }))
  perform('receive', { id, receipt: { [sku]: 5 } }, 'stock')
  assert.equal(doc(id).status, 'Received')
  assert.equal(tyre().cost, 85000)
  assert.throws(() => perform('receive', { id, receipt: { [sku]: 1 } }))
  perform('payPO', { id, amount: 85000, method: 'Bank transfer' })
  assert.equal(cash(), before - 85000)
  assert.equal(openBalance(doc(id)), 7 * 85000)
})
test('physical stock movements preserve totals and trigger alerts', () => {
  const { db, perform, tyre, sku } = setup()
  const before = tyre()
  perform('move', { id: sku, qty: before.shop, place: 'shop', note: 'Move to depot' }, 'stock')
  assert.equal(stock(tyre()), stock(before))
  assert.throws(() => perform('move', { id: sku, qty: 1, place: 'shop', note: 'Negative' }))
  perform(
    'stock',
    { id: sku, direction: 'Remove', place: 'depot', qty: stock(tyre()) - before.min, note: 'Correction' },
    'stock',
  )
  assert.ok(alerts(db()).some((p) => p.id === sku))
})
test('a pending refund reserves the quantity, rejection releases it and approval cannot repeat', () => {
  const { db, perform, tyre, sku, line, doc, cash } = setup()
  const id = perform('Sale', { party: 'customer', lines: [line()], method: 'Cash' })
  const args = { id, sku, qty: 1, reason: 'Size' }
  const pending = perform('request', args, 'customer')
  assert.equal(unitsLeft(db(), doc(id), doc(id).lines[0]), 0)
  assert.throws(() => perform('request', args, 'customer'))
  perform('resolve', { id: pending, approve: false })
  const refund = perform('request', args, 'customer'),
    before = cash(),
    units = stock(tyre())
  perform('resolve', { id: refund, approve: true, restock: true })
  assert.equal(cash(), before - tyre().price)
  assert.equal(stock(tyre()), units + 1)
  assert.throws(() => perform('resolve', { id: refund, approve: true }))
})
test('exchange deducts the replacement, excludes damaged stock and collects only the difference', () => {
  const { db, perform, tyre, sku, line, cash } = setup()
  const id = perform('Sale', { party: 'customer', lines: [line()], method: 'Cash' })
  const p = db().products[1],
    units = stock(tyre()),
    before = cash()
  const ret = perform('return', { id, sku, qty: 1, reason: 'Change', exchange: p.id }, 'sales')
  perform('resolve', { id: ret, approve: true, restock: false }, 'sales')
  assert.equal(stock(tyre()), units)
  assert.equal(stock(tyre(p.id)), stock(p) - 1)
  assert.equal(cash() - before, p.price - tyre().price)
})
test('customers cannot readjust another customer’s sale or submit an unpaid return', () => {
  const { db, perform, line, sku } = setup()
  const id = perform('Sale', { party: db().customers[1].id, lines: [line()], method: 'Cash' })
  assert.throws(() => perform('request', { id, sku, qty: 1, reason: 'Size' }, 'customer'), /another customer/)
  const pending = perform('Sale', { party: 'customer', lines: [line()], method: 'On account' })
  assert.throws(() => perform('request', { id: pending, sku, qty: 1, reason: 'Size' }, 'customer'), /payment/)
})
test('operating income, expenses and ledger periods reconcile', () => {
  const { db, perform, cash } = setup()
  const before = cash()
  for (const [direction, amount] of [
    ['Income', 2000],
    ['Expense', 550],
  ])
    perform('entry', { direction, amount, note: 'Sample', category: 'Service', method: 'Cash' })
  assert.equal(cash() - before, 1450)
  assert.equal(summary(db(), dateKey(1), dateKey(2)).net, 0)
})
test('new tyres can be sold and archived without destroying the invoice', () => {
  const { perform, tyre, doc, line } = setup()
  const sku = perform('product', {
    name: 'Demo',
    brand: 'Test',
    category: 'Farm Tractors',
    size: '123',
    cost: 8800,
    price: 12000,
    min: 2,
    qty: 4,
    active: true,
  })
  const id = perform('Sale', { party: 'customer', lines: [line(1, sku)], method: 'Cash' })
  assert.equal(tyre(sku).shop, 3)
  perform('product', { ...tyre(sku), active: false })
  assert.equal(doc(id).total, 12000)
  assert.equal(sellable(tyre(sku)), false)
})

test('the 13 report tables reconcile with cash, sales, stock and open balances', () => {
  const db = seed()
  const list = reports(db, dateKey(-29), dateKey())
  assert.equal(new Set(list.map((x) => x.title)).size, 13)
  for (const report of list)
    for (const row of report.data) {
      assert.equal(row.length, report.cols.length)
      if (report.totalAt !== null) assert.equal(Number.isFinite(row[report.totalAt]), true)
    }
  const aggregate = (name) => {
    const report = list.find((r) => r.title === name)
    return sum(report.data, (r) => r[report.totalAt])
  }
  const data = summary(db)
  assert.equal(aggregate('Cash flow'), data.net)
  assert.equal(aggregate('Stock valuation'), data.value)
  assert.equal(aggregate('Accounts receivable'), data.due)
  assert.equal(aggregate('Sales register'), data.booked)
  assert.equal(aggregate('Customer purchases'), data.booked)
  const future = reports(db, dateKey(1), dateKey(2))
  assert.ok(future.filter((r) => !r.snapshot).every((r) => r.data.length === 0))
})
test('customer and supplier details, selling prices and checkout settings survive a JSON round trip', () => {
  const { perform, db, tyre, checkout, doc } = setup()
  const cfg = db().settings
  perform('settings', { ...cfg, fee: 1900 })
  perform('supplier', { name: 'Test supplier', phone: '00000' }, 'stock')
  perform('customer', { name: 'Test customer', phone: '077 000 0000' }, 'customer')
  perform('product', { ...tyre(), price: 12500 })
  const id = checkout()
  assert.equal(doc(id).total, 26900)
  assert.equal(db().suppliers[0].name, 'Test supplier')
  assert.equal(db().customers.find((c) => c.id === 'customer').name, 'Test customer')
  assert.deepEqual(JSON.parse(JSON.stringify(db())).docs, db().docs)
})
test('ERP tyres remain searchable by model, category and size even without optional product details', () => {
  const { perform, db, tyre } = setup()
  const id = perform('product', {
    brand: 'Sample',
    name: 'Farm 100',
    size: '235/70R16',
    category: 'Farm Tractors',
    rating: '8 PR',
    active: true,
    min: 2,
    qty: 5,
    price: 41000,
    cost: 32000,
  })
  assert.deepEqual(
    filterMatches({ q: 'Sample farm 100', category: 'Farm Tractors' }, db().products).map((p) => p.id),
    [id],
  )
  const older = { ...tyre(id) }
  delete older.details
  delete older.code
  assert.equal(filterMatches({ q: '235/70R16' }, [older]).length, 1)
  assert.equal(filterMatches({ code: 'E-3' }, [older]).length, 0)
})
test('batch receipts, specific transfers, FIFO allocation and restock preserve actual costs', () => {
  const { db, perform, tyre, sku, line, doc } = setup()
  const old = tyre()
  const data = { id: sku, qty: 4, code: 'SL-42', place: 'depot', cost: 50000, note: 'Supplier' }
  perform('stock', data)
  assert.throws(() => perform('stock', data), /unique/)
  const batchId = db().batches.at(-1).id
  assert.throws(() => perform('move', { ...data, batchId, qty: 5 }), /selected batch/)
  perform('move', { ...data, batchId })
  const id = perform('Sale', { party: 'customer', method: 'Cash', lines: [line(old.shop + 2)] })
  assert.equal(doc(id).lines[0].issueCost, old.shop * old.cost + 100000)
  assert.equal(db().batches.at(-1).shop, 2)
  for (const qty of [old.shop, 1]) {
    const ref = perform('return', { id, sku, qty, reason: 'Wrong size' })
    perform('resolve', { id: ref, approve: true, restock: true })
  }
  assert.equal(db().batches.at(-1).shop, 3)
  for (const p of db().products)
    for (const loc of ['shop', 'depot'])
      assert.equal(
        sum(
          db().batches.filter((b) => b.sku === p.id),
          (b) => b[loc],
        ),
        p[loc],
      )
})
test('cheques reserve outstanding balances without moving cash and settle exactly once', () => {
  const { perform, cash, doc, db, line } = setup(),
    before = cash()
  const sale = {
    party: 'customer',
    lines: [line()],
    method: 'Cheque',
    chequeNo: '0091',
    bank: 'ABC',
    due: dateKey(),
  }
  const id = perform('Sale', sale)
  assert.throws(() => perform('Sale', sale), /already/)
  const ch = db().cheques[0].id
  assert.equal(cash(), before)
  assert.throws(() => perform('paySale', { id, amount: 1, method: 'Cash' }))
  assert.throws(() => perform('cheque', { id: ch, status: 'Cleared' }))
  perform('cheque', { id: ch, status: 'Deposited' })
  perform('cheque', { id: ch, status: 'Cleared' })
  assert.equal(cash() - before, doc(id).total)
  assert.equal(openBalance(doc(id)), 0)
  assert.throws(() => perform('cheque', { id: ch, status: 'Cleared' }))
})
test('bounced partial cheques reopen the receivable for cash collection', () => {
  const { perform, db, doc, line, cash } = setup()
  const id = perform('Sale', { party: 'customer', method: 'On account', lines: [line()] })
  const before = cash()
  perform('paySale', { id, method: 'Cheque', amount: 2000, bank: 'Test', due: dateKey(), chequeNo: '0001' })
  const ch = db().cheques[0].id
  perform('cheque', { id: ch, status: 'Deposited' })
  perform('cheque', { id: ch, status: 'Bounced', reason: 'Returned' })
  assert.equal(cash(), before)
  perform('paySale', { id, method: 'Cash', amount: doc(id).total })
  assert.equal(cash() - before, doc(id).total)
})
test('area order ownership, failed attempt, retry and one exact COD receipt', () => {
  let db = seed()
  const order = db.docs.find((d) => d.delivery === 'Delivery')
  const route = (id, step, extra = {}) => {
    db = transact(db, { role: 'Agent', id }, { type: 'route', id: order.id, step, ...extra }).db
  }
  assert.equal(order.agent, 'agent')
  assert.throws(() => route('agent2', 'Accept'), /your delivery/)
  assert.throws(() =>
    transact(db, role('sales'), { type: 'assign', id: order.id, agent: 'agent2', area: 'Colombo' }),
  )
  const before = summary(db).net
  for (const step of ['Accept', 'Prepare', 'Dispatch']) route('agent', step)
  assert.throws(() => transact(db, role('sales'), { type: 'void', id: order.id }))
  route('agent', 'Fail', { note: 'Gate closed' })
  route('agent', 'Dispatch')
  assert.throws(() => route('agent', 'Deliver', { note: 'Test', collected: 1 }))
  route('agent', 'Deliver', { note: 'Test', collected: order.total })
  assert.equal(summary(db).net - before, order.total)
  assert.throws(() => route('agent', 'Deliver', { note: 'Test', collected: order.total }))
})
test('new territories route future orders and prevent disabling an assigned agent', () => {
  const { perform, checkout, doc } = setup()
  const details = { name: 'Agent test', phone: '044', areas: 'Negombo, Chilaw', active: true }
  const id = perform('agent', details)
  const order = checkout({ area: 'Negombo' })
  assert.equal(doc(order).agent, id)
  assert.throws(() => perform('agent', { ...details, id, active: false }))
  perform('assign', { id: order, area: 'Other', agent: 'agent2' })
  perform('agent', { ...details, id, active: false })
  assert.throws(() => checkout({ area: 'Negombo' }))
})
import { earnings } from '../src/commerce/performance.js'
test('agent pay excludes delivery, prevents duplicate payout and flags returns after pay', () => {
  const { db, perform, doc, cash } = setup()
  const agent = 'agent',
    month = dateKey().slice(0, 7),
    target = 1
  const score = () => earnings(db(), agent, month)
  const plan = { agent, month, target, rate: '2.5', bonus: 1000, benefit: 'Fuel' }
  perform('plan', plan)
  const before = score().sales,
    d = db().docs.find((x) => x.delivery === 'Delivery')
  for (const step of ['Accept', 'Prepare', 'Dispatch', 'Deliver'])
    perform('route', { id: d.id, step, collected: d.total, note: 'Signed' })
  assert.equal(score().sales - before, d.total - d.fee)
  const payment = { agent, month, amount: score().balance },
    current = cash()
  assert.equal(payment.amount, Math.round(score().sales * 0.025) + 1000)
  assert.throws(() => perform('payout', payment, 'sales'))
  perform('payout', payment)
  assert.equal(current - cash(), payment.amount)
  assert.throws(() => perform('payout', payment))
  assert.throws(() => perform('plan', plan))
  const ref = perform('return', { id: d.id, qty: 1, sku: doc(d.id).lines[0].id, reason: 'Wrong size' })
  perform('resolve', { id: ref, approve: true, restock: true })
  assert.equal(score().sales, before)
  assert.ok(score().balance < 0)
})
import { profit } from '../src/commerce/profit.js'
test('period profit follows completed sales and actual cost, including refunds and losses', () => {
  const { db, perform, tyre, sku, line, checkout } = setup()
  const read = () => profit(db(), dateKey(), dateKey())
  const base = read(),
    p = tyre()
  checkout()
  assert.equal(read().net, base.net)
  const id = perform('Sale', { party: 'customer', method: 'On account', lines: [line()] })
  assert.equal(read().net - base.net, p.price - p.cost)
  perform('paySale', { id, amount: p.price, method: 'Cash' })
  assert.equal(read().net - base.net, p.price - p.cost)
  const req = perform('return', { id, qty: 1, sku, reason: 'Size' })
  perform('resolve', { id: req, approve: true, restock: true })
  assert.equal(read().net, base.net)
  perform('settings', { ...db().settings, capital: 500000 })
  perform('entry', { amount: 2000000, category: 'Rent', direction: 'Expense', method: 'Cash', note: 'Test' })
  assert.equal(read().roi, ((base.net - 2000000) / 500000) * 100)
  assert.ok(read().net < 0)
  perform('settings', { ...db().settings, capital: 0 })
  assert.equal(read().roi, null)
})
test('enquiry listing requires confirmation then flows into exact SKU checkout after inventory edits', () => {
  const { perform, db, tyre, doc, checkout, line } = setup()
  const p = db().products.find((x) => x.verify)
  const details = { ...p, price: 42000, cost: 28000, size: '8.25-16', construction: 'Bias', qty: 4 }
  assert.throws(() => perform('product', details))
  perform('product', { ...details, confirmed: true })
  assert.equal(tyre(p.id).verify, false)
  perform('product', { ...tyre(p.id), price: 39999 })
  assert.ok(filterMatches({ q: p.id }, db().products).some((x) => x.id === p.id))
  const order = checkout({ lines: [line(4, p.id)], delivery: 'Pickup' })
  assert.equal(doc(order).total, 4 * 39999)
  assert.throws(() => checkout({ lines: [line(1, p.id)] }))
})
test('customer chat and staff offer lead to one owner-bound exact checkout', () => {
  const { perform, sku, tyre, checkout, doc, db } = setup()
  const price = tyre().price - 1500
  const id = perform(
    'ask',
    { sku, qty: 2, channel: 'Chat', phone: '077 123 4567', wanted: price - 250 },
    'customer',
  )
  perform('chat', { id, body: 'Can you collect tomorrow?' }, 'sales')
  perform('chat', { id, body: 'Yes' }, 'customer')
  assert.throws(() =>
    transact(db(), { id: 'google-preview', role: 'Customer' }, { type: 'chat', id, body: 'no' }),
  )
  assert.throws(() => perform('accept', { id, price }, 'customer'))
  perform('offer', { id, price, expiry: dateKey(1) }, 'sales')
  assert.throws(() => perform('accept', { id, price: price - 1 }, 'customer'))
  perform('accept', { id, price }, 'customer')
  const request = { deal: id, lines: [{ id: sku, qty: 2, price }] }
  assert.throws(
    () => transact(db(), role('customer'), { ...request, type: 'checkout' }, dateKey(2)),
    /expired/,
  )
  assert.throws(
    () => transact(db(), { id: 'google-preview', role: 'Customer' }, { ...request, type: 'checkout' }),
    /Agreement/,
  )
  for (const change of [{ qty: 1 }, { price: 1 }, { id: db().products[1].id }]) {
    assert.throws(() => checkout({ ...request, lines: [{ ...request.lines[0], ...change }] }))
  }
  const order = checkout({ ...request, area: 'Colombo' })
  assert.equal(doc(order).total, 2 * price + db().settings.fee)
  assert.equal(doc(order).source, id)
  assert.equal(db().deals[0].order, order)
  assert.throws(() => checkout(request))
})
test('phone agreements cannot bypass stock controls or apply a higher price', () => {
  const { perform, sku, tyre, checkout, db } = setup()
  const price = tyre().price - 500
  const id = perform(
    'ask',
    { sku, qty: 2, channel: 'Call', phone: '077 123 4567', wanted: price },
    'customer',
  )
  perform('offer', { id, price, expiry: dateKey() }, 'sales')
  perform('accept', { id, price }, 'customer')
  perform('product', { ...tyre(), price: price - 1 })
  assert.throws(() => checkout({ deal: id, lines: [{ id: sku, qty: 2, price }] }), /price changed/)
  perform('Sale', { party: 'customer', lines: [{ id: sku, qty: stock(tyre()) }], method: 'Cash' })
  assert.throws(() => checkout({ deal: id, lines: [{ id: sku, qty: 2, price: price - 1 }] }), /available/)
  assert.equal(db().deals[0].status, 'Accepted')
})
import { upgrade } from '../src/commerce/schema.js'
test('old browser data upgrades idempotently, including outstanding legacy cancellations', () => {
  const { db, checkout } = setup()
  const id = checkout()
  const legacy = structuredClone(db())
  for (const field of ['batches', 'plans', 'agents', 'cheques', 'payouts', 'deals']) delete legacy[field]
  delete legacy.settings.capital
  const order = legacy.docs.find((d) => d.id === id)
  for (const l of order.lines) delete l.parts
  const old = structuredClone(legacy)
  const upgraded = upgrade(legacy)
  assert.deepEqual(upgraded.docs, old.docs)
  assert.deepEqual(upgraded.cash, old.cash)
  assert.deepEqual(upgraded.products, old.products)
  assert.deepEqual(upgrade(structuredClone(upgraded)), upgraded)
  const result = transact(upgraded, role('customer'), { id, type: 'cancelOrder' }).db
  assert.equal(summary(result).units, summary(upgraded).units + 2)
  assert.equal(summary(result).value, summary(upgraded).value + order.lines[0].cost * 2)
})
test('future cheques, cancellation and withdrawals retain one balanced ledger', () => {
  const { perform, db, doc, checkout, cash } = setup()
  const id = checkout({ method: 'Pay on delivery' }),
    net = cash()
  perform('paySale', {
    id,
    method: 'Cheque',
    bank: 'Sample',
    chequeNo: '011',
    due: dateKey(4),
    amount: doc(id).total,
  })
  const ch = db().cheques[0].id
  assert.throws(() => perform('cheque', { id: ch, status: 'Deposited' }))
  perform('cancelOrder', { id }, 'customer')
  assert.equal(db().cheques[0].status, 'Withdrawn')
  assert.equal(cash(), net)
  assert.throws(() => perform('cheque', { id: ch, status: 'Cleared' }))
})
test('declines, withdrawals and inactive agents cannot complete restricted operations', () => {
  const { perform, db, sku, tyre } = setup()
  for (const action of ['decline', 'withdraw']) {
    const price = tyre().price - 100
    const id = perform(
      'ask',
      { sku, qty: 1, channel: 'Chat', phone: '077 123 4567', wanted: price },
      'customer',
    )
    perform(action, { id }, action === 'withdraw' ? 'customer' : 'sales')
    assert.throws(() => perform('offer', { id, price, expiry: dateKey() }, 'sales'))
  }
  const order = db().docs.find((x) => x.delivery === 'Delivery')
  for (const type of ['entry', 'payout', 'assign', 'agent', 'offer', 'stock', 'Sale', 'paySale'])
    assert.throws(() => transact(db(), { id: 'agent', role: 'Agent' }, { type, id: order.id }), /permitted/)
})
