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
  // Retain coverage of historic full-receipt purchases loaded from storage.
  delete s.doc(po).matching
  delete s.doc(po).matchedTotal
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

import { free } from '../src/commerce/suite/crm.js'
import { wallet } from '../src/commerce/rewards.js'
import { profit } from '../src/commerce/profit.js'
import { ledger } from '../src/commerce/books.js'
import { alerts } from '../src/commerce/domain.js'
test('12-14 one restock, one customer, cancelled points expire on their original date', () => {
  const s = setup(),
    p = s.db.products.find((p) => p.price && !stock(p))
  for (const { id: party } of s.db.customers.slice(0, 2)) s.op('Backorder', { party, sku: p.id, qty: 1 })
  s.post({ type: 'stock', id: p.id, direction: 'Add', qty: 1, place: 'shop', note: 'new' })
  assert.equal(s.rows('backorder').filter((x) => x.status === 'Ready').length, 1)
  assert.equal(
    free(
      s.db,
      s.db.products.find((x) => x.id === p.id),
      dateKey(),
    ),
    0,
  )
  const count = (n) => wallet(s.db, s.party, dateKey(n)).balance
  const base = count(2)
  const offer = s.op('Create offer', {
    name: 'Holiday',
    from: dateKey(),
    to: dateKey(2),
    days: 1,
    remind: 1,
    budget: 500,
  })
  s.op('Award points', { id: offer, party: s.party, points: 500 })
  const id = checkout(s, { delivery: 'Pickup', method: 'Pay on pickup', redeem: 500 })
  s.post({ type: 'cancelOrder', id }, 'customer')
  assert.equal(count(2), base)
  recall(s)
  assert.ok(alerts(s.db).some((x) => x.id === s.p.id))
})
test('15-16 workshop duration and operating cost', () => {
  const s = setup(),
    v = vehicle(s)
  function book(slot) {
    const id = s.op('Book service', {
      vehicle: v,
      party: s.party,
      service: 'Fitting',
      mode: 'Workshop',
      location: 'HQ',
      visit: dateKey(),
    })
    s.op('Assign technician', { id, technician: 'A', slot, duration: 120 })
    return id
  }
  const id = book('09:30')
  assert.throws(() => book('10:30'), /overlap/)
  book('11:30')
  const net = () => profit(s.db, dateKey(), dateKey()).net,
    before = net()
  s.op('Cost job', { id, bay: 'B', rate: 1500, hours: 2, travel: 4000 })
  s.op('Complete job', { id, amount: 15000, note: 'Done' })
  assert.equal(net() - before, 8000)
})
test('17-20 partial receipts, transfers, dated capital and front desk cash', () => {
  const s = setup(),
    id = s.post({
      type: 'Purchase',
      party: s.db.suppliers[0].id,
      lines: [{ id: s.p.id, qty: 10, price: 100 }],
    })
  s.post({ type: 'order', id })
  s.post({ type: 'receive', id, receipt: { [s.p.id]: 6 } })
  assert.equal(ledger(s.db).find((x) => x.ref === id).amount, 600)
  s.op('Close short PO', { id, note: 'short' })
  assert.equal(s.doc(id).total, 600)
  transfer(s, 'HQ', 'OPEN-' + s.p.id, branch(s, 'A'), 2)
  assert.ok(ledger(s.db.branches[0]).some((x) => x.credit === 'Branch clearing'))
  s.op('Record invested capital', { from: dateKey(), amount: 5000000, note: 'Demo' })
  assert.equal(profit(s.db, dateKey(), dateKey()).capital, 5000000)
  s.sale()
  assert.equal(s.db.cash[0].desk, 'Front desk')
})

test('11 distinct scan codes are unique even across a different size', () => {
  const s = setup(),
    data = { type: 'product', active: true, min: 2, cost: 100, price: 120, barcode: 'SKU-ABC' }
  s.post({ ...data, id: s.p.id })
  assert.throws(() => s.post({ ...data, id: s.db.products[1].id }), /barcode/)
})

import { catalogue } from '../src/catalogue.js'
import { matches } from '../src/commerce/advanced/trade.js'
test('21-22 publish only verified rows once and match a year range', () => {
  const s = setup(),
    p = catalogue.find((x) => x.reference),
    a = {
      confirmed: 'yes',
      source: 'example',
      lines: [p.id, p.construction === 'Ask HMTP' ? 'Bias' : p.construction, 50000, 30000, 3, 'LOT1'].join(
        ',',
      ),
    }
  s.op('Publish verified stock', a)
  assert.equal(s.db.products.find((x) => x.id === p.id).depot, 3)
  assert.throws(() => s.op('Publish verified stock', a))
  const f = {
    sku: p.id,
    make: 'A',
    model: 'B',
    variant: 'C',
    year: 2019,
    through: 2022,
    axle: 'Front',
    source: 'example',
    verified: dateKey(),
  }
  s.op('Verify fitment', f)
  assert.equal(matches(s.db, { ...f, year: 2022 }).length, 1)
  assert.equal(matches(s.db, { ...f, year: 2023 }).length, 0)
})
test('23-25 signed quote checks out with locked prices and its reserved stock once', () => {
  const s = setup(),
    id = s.post({
      type: 'Quote',
      party: s.party,
      expiry: dateKey(3),
      lines: [{ id: s.p.id, price: s.p.price - 2000, qty: 12 }],
    })
  s.op('Reserve stock', { id, until: dateKey(1) })
  s.op('Accept quotation', { id, total: s.doc(id).total }, 'customer')
  const buy = () =>
    checkout(s, {
      quote: id,
      lines: s.doc(id).lines,
      delivery: 'Pickup',
      method: 'Pay on pickup',
      pickupDay: dateKey(1),
      pickupTime: '09:00',
    })
  const doc = buy()
  assert.equal(s.doc(doc).total, s.doc(id).total)
  assert.throws(buy)
  assert.throws(() => s.post({ type: 'convert', id, method: 'Cash' }))
})
test('26-28 limits, local enquiry and two-step change approval', () => {
  const s = setup(),
    owner = s.db.customers[1].id,
    co = s.op('Register company', { party: owner, name: 'Demo' })
  s.op('Add buyer', { id: co, buyer: s.party })
  s.op('Buyer limit', { id: co, buyer: s.party, limit: 5 })
  const bulk = s.op('Import bulk order', { po: 'A1', site: 'Site', lines: s.p.id + ',1' }, 'customer')
  assert.throws(
    () => s.op('Review bulk order', { id: bulk, status: 'Approved' }, { id: owner, role: 'Customer' }),
    /exception/,
  )
  const lead = s.op(
    'Request fitment',
    { note: 'sidewall', consent: 'yes', due: dateKey(), callback: 'morning' },
    'customer',
  )
  s.op('Quote enquiry', { id: lead, sku: s.p.id, qty: 2, expiry: dateKey(4) }, 'sales')
  const order = checkout(s, { method: 'Pay on delivery' }),
    id = s.op(
      'Request change',
      { id: order, sku: s.p.id, line: s.p.id, qty: 2, address: 'New', note: 'two' },
      'customer',
    )
  s.op('Review order change', { id, decision: 'Offered', note: 'ready' }, 'sales')
  assert.equal(s.doc(order).status, 'Placed')
  s.op('Decide change', { id, decision: 'Accept' }, 'customer')
  assert.equal(s.doc(order).status, 'Cancelled')
  assert.equal(s.db.docs[0].lines[0].qty, 2)
})

import { wearTrend, packList, landedVariance } from '../src/commerce/review/fleet.js'
import { earnings } from '../src/commerce/performance.js'
test('31–34 verified positions, two readings, casing custody and call-out holds', () => {
  const s = setup(),
    v = vehicle(s),
    unit = tag(s)
  s.sale()
  s.op('Verify axle plan', { id: v, template: 'Bike', sizes: s.p.size + ',XL', source: 'card' })
  const fit = (position) => s.op('Fit tyre', { unit, vehicle: v, position })
  assert.throws(() => fit('2C'), /sizes/)
  assert.throws(() => fit('1L'))
  const id = fit('1C')
  for (const meter of [100, 200])
    s.op('Site survey', {
      id: unit,
      meter,
      readings: meter === 100 ? '9,10,9' : '8,9,8',
      site: 'pit',
      pressure: 34,
      condition: 'Monitor',
      limit: 4,
      note: 'test',
    })
  assert.match(wearTrend(s.db, s.rows('inspection')[0]), /400 hours/)
  s.op('Remove tyre', { id, note: 'service' })
  const c = s.op('Send casing', { id: unit, vendor: 'A' })
  assert.throws(() => fit('1C'))
  s.op('Receive casing', { id: c, cost: 100, note: 'ok', status: 'Returned' })
  fit('1C')
  const j = s.op('Book service', {
    vehicle: v,
    party: s.party,
    mode: 'Mobile',
    location: 'Road',
    service: 'Fitting',
    visit: dateKey(),
  })
  const left = () => free(s.db, s.db.products[0], dateKey()),
    before = left()
  s.op('Reserve call-out', {
    id: j,
    slot: '10:00',
    van: 'A',
    technician: 'B',
    sku: s.p.id,
    qty: 1,
    response: 30,
    window: 'now',
    travel: 500,
  })
  assert.equal(left(), before - 1)
  s.op('Reschedule call-out', { id: j, visit: dateKey(1), note: 'delay' })
  assert.equal(left(), before)
})
test('35,38–40 delivery capacity, verified scans, partial refusal and outstanding balance', () => {
  const s = setup()
  tag(s)
  s.op('Delivery zone', { area: 'Colombo', capacity: 1, base: 500, rate: 100, lift: 50 })
  s.op('Set DOT contract', { party: s.party, weeks: 500, note: 'demo' })
  s.op('Register serial', { serial: 'QATEST2', batch: 'OPEN-' + s.p.id, dot: '1225', warranty: 500 })
  const id = checkout(s, {
    lines: [{ id: s.p.id, qty: 2, price: s.p.price }],
    lift: 'Yes',
    window: '9-12',
    method: 'Pay on delivery',
  })
  assert.equal(s.doc(id).fee, 1300)
  const step = (step, extra = {}) => s.post({ type: 'route', id, step, note: 'test', ...extra })
  step('Accept')
  step('Prepare')
  assert.throws(() => step('Dispatch'), /scan/)
  s.op('Locate lot', { id: 'OPEN-' + s.p.id, bin: 'A' })
  for (const x of packList(s.db, s.doc(id), dateKey()))
    s.op('Pack unit', { id, key: x.key, bin: 'A', serial: x.serial, check: 'Checked' })
  step('Dispatch')
  assert.throws(() => step('Deliver', { collected: s.doc(id).total }), /partial/)
  step('Part', { sku: s.p.id, qty: 1 })
  const agent = s.doc(id).agent
  s.op('Close refused balance', { id, note: 'one returned', serials: 'QATEST2' })
  assert.equal(s.doc(id).total, s.p.price + 1300)
  s.post({ type: 'paySale', id, amount: s.doc(id).total, method: 'Cash' })
  assert.equal(earnings(s.db, agent, dateKey().slice(0, 7)).lines.find((l) => l.id === id).net, s.p.price)
})
test('36–37 paid receipt, shipment variance and supplier cash recovery post once', () => {
  const s = setup(),
    po = s.post({
      type: 'Purchase',
      party: s.db.suppliers[0].id,
      lines: [{ id: s.p.id, qty: 10, price: 100 }],
    })
  // Retain coverage of historic full-receipt purchases loaded from storage.
  delete s.doc(po).matching
  delete s.doc(po).matchedTotal
  s.post({ type: 'order', id: po })
  const ship = s.op('Ship import', {
    po,
    container: 'A',
    eta: dateKey(),
    deposit: 100,
    fx: 100,
    foreign: 10,
    clearing: 0,
  })
  s.post({ type: 'receive', id: po, receipt: { [s.p.id]: 10 } })
  s.op('Update shipment', { id: ship, status: 'Final', invoice: 'AB', fx: 110, clearing: 40, eta: dateKey() })
  assert.equal(landedVariance(s.db, s.rows('shipment')[0]).leftShare, 140)
  s.post({ type: 'payPO', id: po, method: 'Cash', amount: 1000 })
  const lot = s.db.batches.find((b) => b.ref === po)
  const id = s.op('Authorise supplier return', {
    batch: lot.id,
    qty: 1,
    place: lot.shop ? 'shop' : 'depot',
    authority: 'OK',
    note: 'defect',
  })
  s.op('Dispatch supplier return', { id })
  s.op('Supplier credit note', { id, credit: 'CN1', tax: 0 })
  s.op('Recover supplier credit', { id, mode: 'Cash' })
  assert.equal(s.db.cash[0].amount, 100)
  assert.throws(() => s.op('Recover supplier credit', { id, mode: 'Cash' }))
})

import { statement } from '../src/commerce/statements.js'
import {
  inbox,
  dayEnd,
  scopePreview,
  scenario,
  chart,
  backupText,
  inspectBackup,
  ownerReport,
} from '../src/commerce/review/office.js'
test('41 independent allocation reversal and unapplied advance refund preserve entries', () => {
  const s = setup(),
    doc = s.sale({ method: 'On account' })
  const dep = s.op('Receive deposit', { party: s.party, reference: 'D-TEST', amount: 2500, method: 'Cash' })
  const line = s.op('Apply deposit', { id: dep, doc, amount: 2000 })
  const request = (mode, id, amount) =>
    s.op('Request advance adjustment', { mode, id, amount, note: 'error' }, 'accounts')
  const approve = (id) => s.op('Review advance', { id, status: 'Approved' })
  const id = request('Reverse', line)
  assert.throws(() => s.op('Review advance', { id, status: 'Approved' }, 'accounts'))
  assert.ok(inbox(s.db, { id: 'admin', role: 'Manager' }).some((x) => x.id === id))
  approve(id)
  assert.throws(() => approve(id))
  assert.equal(s.doc(doc).paid, 0)
  assert.equal(s.rows('allocation').length, 2)
  approve(request('Refund', dep, 1500))
  assert.equal(s.rows('deposit')[0].left, 1000)
  assert.equal(statement(s.db, { id: 'admin', role: 'Manager' }, s.party).unapplied, 1000)
  assert.throws(() => request('Refund', dep, 1100))
})
test('42–43 collection follows original cheque, respects invoice cap, bank references scoped', () => {
  const s = setup(),
    doc = s.sale({ method: 'Cheque', bank: 'A', chequeNo: 'new', due: dateKey() }),
    id = s.db.cheques[0].id
  s.post({ type: 'cheque', id, status: 'Withdrawn', reason: 'closed' })
  const act = (method, amount) =>
    s.op('Cheque follow-up', {
      id,
      method,
      amount,
      fee: 10,
      bank: 'B',
      chequeNo: 'new',
      note: 'promise',
      promise: dateKey(),
    })
  act('Cash', 500)
  assert.throws(() => act('Cheque', s.doc(doc).total))
  act('Cheque', s.doc(doc).total - 500)
  assert.equal(s.db.cheques[0].replaces, id)
  assert.throws(() => act('Cash', 100))
  const account = s.op('Add bank account', { name: 'Savings' }),
    csv = dateKey() + ',TST,500'
  s.op('Import statement', { csv })
  s.op('Import statement', { csv, account })
  assert.throws(() => s.op('Import statement', { csv, account }))
  const bucket = dayEnd(s.db, dateKey()).find((x) => x.name === 'Front desk')
  s.op('Reconcile day end', { ...bucket, actual: bucket.expected, through: dateKey(), note: 'matched' })
  assert.ok(dayEnd(s.db, dateKey()).find((x) => x.name === bucket.name).check)
})
test('44–45 journals balance, reverse, and simulations never mutate issued tax', () => {
  const s = setup(),
    codes = chart(s.db),
    code = (name) => codes.find((x) => x.name === name).code
  const lines = [
    'D,' + code('Operating expenses') + ',500,Site',
    'D,' + code('Equipment') + ',500,HQ',
    'C,' + code('Accrued expenses') + ',1000,City',
  ]
  const submit = (lines) =>
    s.op('Submit journal batch', { lines: lines.join('\n'), posting: dateKey(), note: 'costs' }, 'accounts')
  assert.throws(() => submit(lines.slice(1)))
  const id = submit(lines)
  s.op('Review journal batch', { id, status: 'Approved' })
  assert.equal(s.db.journals.filter((x) => x.batch === id).length, 2)
  s.op('Reverse journal batch', { id, posting: dateKey(), note: 'wrong period' })
  assert.equal(s.db.journals.filter((x) => x.batch === id).length, 4)
  assert.throws(() => s.op('Reverse journal batch', { id, posting: dateKey(), note: 'again' }))
  const doc = s.sale()
  s.post({ type: 'taxRule', id: 'VAT', name: 'VAT', enabled: true, rate: 12, base: 100 })
  const out = scenario(s.db, {
    tax: 'VAT',
    rate: 10,
    Product: 1000,
    Service: 100,
    Delivery: 100,
    exempt: 'Service',
    day: dateKey(),
  })
  assert.deepEqual(
    out.map((x) => x[2].tax),
    [100, 0, 10],
  )
  assert.equal(s.doc(doc).bill.tax, 0)
  assert.equal(s.rows('taxEdit')[0].rule.rate, 12)
})
test('46–49 commission corrections, role scope, outcome drill-through and backup integrity', () => {
  const s = setup(),
    agent = 'agent',
    month = dateKey().slice(0, 7),
    doc = s.sale({ agent })
  const balance = () => earnings(s.db, agent, month).balance
  const id = s.post({ type: 'payout', agent, month, amount: balance() })
  approve(s, ret(s, doc))
  const adjustment = s.op('Request commission recovery', { id, note: 'returned' }, 'accounts')
  s.op('Review commission recovery', { id: adjustment, status: 'Approved' })
  assert.equal(balance(), 0)
  const next = s.rows('clawback')[0].period
  assert.ok(earnings(s.db, agent, next).balance < 0)
  assert.equal(scopePreview(s.db, { branch: 'HQ', page: 'sales', role: 'Inventory' }).allowed, false)
  assert.equal(scopePreview(s.db, { branch: 'Elsewhere', page: 'sales', role: 'Manager' }).allowed, false)
  assert.ok(
    ownerReport(s.db, { from: dateKey(), to: dateKey(), agent }).current.placed.some((x) => x.id === doc),
  )
  branch(s, 'Another')
  const raw = backupText(s.db)
  assert.equal(inspectBackup(raw).length, 2)
  assert.throws(() => inspectBackup(raw.slice(5)))
  assert.throws(() => inspectBackup(raw.replace('"version":1', '"version":2')))
  assert.equal(backupText(s.db), raw)
})

import { t } from '../src/commerce/suite/locale.js'
test('29–30 no-match and checkout validation messages are distinct across all three store locales', () => {
  for (const key of [
    'No tyres match these filters.',
    'No verified match. Ask the shop to check your vehicle details.',
    'A price changed. Review your basket.',
    'Sales invoice',
    'Return or exchange',
    'View order',
  ]) {
    assert.equal(new Set(['en', 'si', 'ta'].map((lang) => t(key, lang))).size, 3)
  }
})
test('Zoned COD amendments recalculate units, assistance and required trips before acceptance', () => {
  const s = setup()
  s.op('Delivery zone', { area: 'Colombo', capacity: 1, rate: 40, lift: 100, base: 50 })
  const order = checkout(s, { method: 'Pay on delivery', window: 'Morning', lift: 'Yes' })
  const id = s.op(
    'Request change',
    { id: order, sku: s.p.id, line: s.p.id, qty: 2, address: 'Road', note: 'two' },
    'customer',
  )
  s.op('Review order change', { id, decision: 'Offered', note: 'yes' }, 'sales')
  s.op('Decide change', { id, decision: 'Accept' }, 'customer')
  assert.equal(s.db.docs[0].fee, 380)
  assert.equal(s.db.docs[0].plan.window, 'Morning')
})
