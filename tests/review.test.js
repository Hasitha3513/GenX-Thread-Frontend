import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, dateKey, profile, stock } from '../src/commerce/domain.js'
import { records } from '../src/commerce/suite/core.js'
function setup() {
  let db = seed()
  const post = (a, who = 'admin', n = 0) => {
    const r = transact(
      db,
      typeof who === 'string' ? { id: who, role: profile[who]?.role || 'Agent' } : who,
      a,
      dateKey(n),
    )
    db = r.db
    return r.ref
  }
  const op = (op, data = {}, ...args) => post({ type: 'operation', op, ...data }, ...args)
  const rows = (k) => records(db, k)
  const doc = (id) => db.docs.find((d) => d.id === id)
  const p = db.products[0],
    party = 'customer',
    lines = [{ id: p.id, qty: 1 }]
  const sale = (data = {}) => post({ type: 'Sale', party, method: 'Cash', lines, ...data })
  return {
    op,
    post,
    rows,
    doc,
    p,
    party,
    lines,
    sale,
    get db() {
      return db
    },
  }
}
import { affected } from '../src/commerce/advanced/service.js'
const tag = (s) =>
  s.op('Register serial', { serial: 'QATEST1', batch: 'OPEN-' + s.p.id, dot: '1225', warranty: 500 })
const recall = (s) => s.op('Recall batch', { batch: 'OPEN-' + s.p.id, note: 'demo recall' })
const vehicle = (s) =>
  s.op('Add vehicle', {
    name: 'H1',
    size: s.p.size,
    model: 'Truck',
    party: s.party,
    axles: 2,
    measure: 'hours',
    meter: 10,
  })
const ret = (s, id, extra = {}, who) =>
  s.post({ type: 'return', id, sku: s.p.id, qty: 1, reason: 'Wrong fit', ...extra }, who)
const approve = (s, id, serials = [], who) =>
  s.post({ type: 'resolve', id, approve: true, restock: true, serials }, who)
const transfer = (s, source, lot, destination, qty) => {
  const id = s.op('Dispatch transfer', { lot, source, destination, qty })
  s.op('Receive transfer', { id, qty })
  return s.rows('transfer')[0].receipts[0].batch
}
const branch = (s, name) => s.op('Add branch', { name, address: 'A', capital: 0 })
test('01-03 holds span received transfers, exchanges and workshop fitment', () => {
  const s = setup(),
    a = branch(s, 'A'),
    b = branch(s, 'B'),
    lot = transfer(s, 'HQ', 'OPEN-' + s.p.id, a, 2)
  transfer(s, a, lot, b, 1)
  const v = vehicle(s),
    unit = tag(s),
    id = s.sale()
  const r = ret(s, id, { exchange: s.db.products[1].id })
  const rc = recall(s)
  for (const sub of s.db.branches) assert.ok(sub.batches.find((x) => x.depot).recall)
  assert.throws(() => s.op('Fit tyre', { unit, vehicle: v, position: '1L' }), /recall/i)
  approve(s, r, ['QATEST1'])
  assert.ok(affected(s.db, s.db.returns[0].parts[0].batch).some((x) => x.id === id))
  for (const d of affected(s.db, 'OPEN-' + s.p.id))
    s.op('Log recall response', { id: rc, doc: d.id, status: 'Checked', note: 'OK' })
  s.op('Close recall', { id: rc, note: 'done' })
  for (const sub of s.db.branches) assert.ok(!sub.batches.find((x) => x.depot).recall)
})
test('04-05 trade-ins keep issued slots and partial awards block full refunds', () => {
  for (const claim of [true, false]) {
    const s = setup(),
      unit = tag(s),
      doc = s.sale()
    if (claim) {
      const id = s.op('Open claim', { unit, note: 'Wear' })
      s.op('Inspect claim', { id, note: 'Review' })
      s.op('Partial award', { id, cost: 100000, rate: 60, note: 'Demo' })
    } else s.op('Issue buyback', { serial: 'QATEST1', party: s.party, value: 50000, note: 'Trade in' })
    const r = ret(s, doc)
    assert.throws(() => approve(s, r, claim ? ['QATEST1'] : []))
  }
})
const checkout = (s, extra = {}) =>
  s.post(
    {
      ...s.db.customers[0],
      type: 'checkout',
      lines: [{ id: s.p.id, qty: 1, price: s.p.price }],
      delivery: 'Delivery',
      area: 'Colombo',
      method: 'Credit',
      ...extra,
    },
    'customer',
  )
test('06-07 revoked credit and unmatched bills require resolution', () => {
  const s = setup(),
    id = checkout(s)
  s.post({ type: 'credit', id: s.party, limit: 0, days: 30, enabled: false })
  const step = (x) => s.post({ type: 'route', id, step: x })
  step('Accept')
  step('Prepare')
  assert.throws(() => step('Dispatch'), /credit/i)
  const po = s.post({
    type: 'Purchase',
    party: s.db.suppliers[0].id,
    lines: [{ id: s.p.id, qty: 10, price: 100 }],
  })
  s.post({ type: 'order', id: po })
  s.post({ type: 'receive', id: po, receipt: { [s.p.id]: 10 } })
  const bill = s.op(
    'Match supplier bill',
    { line: po + '|' + s.p.id, bill: 'TEST', qty: 10, price: 150 },
    'accounts',
  )
  const pay = () => s.post({ type: 'payPO', id: po, method: 'Bank transfer', amount: 1000 }, 'accounts')
  assert.throws(pay, /dispute/i)
  s.op('Correct supplier bill', { id: bill, qty: 10, price: 100, note: 'amended invoice' })
  pay()
})
test('08-10 tender refunds, self review and distinct patterns', () => {
  const s = setup()
  approve(s, ret(s, s.sale({ method: 'Card demo' })))
  assert.equal(s.db.cash[0].method, 'Card demo')
  const id = ret(s, s.sale(), {}, 'sales')
  assert.throws(() => approve(s, id, [], 'sales'), /review/i)
  const p = s.db.products.filter((x) => x.size === '12.4X24' && x.brand === 'NDR Vietnam')
  assert.throws(() => s.op('Map variant', { model: p[0].id, sku: p[1].id, note: 'check' }))
})
