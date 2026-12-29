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
import { drill } from '../src/commerce/advanced/shared.js'
test('G06-G08 transaction retries, stale revisions, named operator permissions and change history', () => {
  const s = setup(),
    a = { requestId: 'A', expectedRevision: 0 }
  const id = s.sale(a)
  assert.equal(s.sale(a), id)
  assert.throws(() => s.sale({ ...a, requestId: 'B' }), /Stale/)
  assert.equal(s.db.audit.length, 1)
  assert.ok(s.db.audit[0].changes.some((x) => x[0].includes(id)))
  const emp = s.op('Add employee login', { login: 'nia', name: 'Nia', role: 'Sales', mode: 'View only' })
  const u = { id: 'staff-nia', role: 'Sales' }
  assert.throws(() => s.post({ type: 'customer', name: 'Demo' }, u), /view-only/)
  s.op('Change employee access', { id: emp, role: 'Inventory', mode: 'Read and write', state: 'Active' })
  assert.throws(() => s.post({ type: 'customer', name: 'Demo' }, u), /changed/)
})
test('G09-G10 restore snapshot in isolation and deduplicate simulated card settlements', () => {
  const s = setup()
  s.op('Save snapshot')
  const id = s.sale({ method: 'Card demo' })
  assert.ok(!drill(s.db.snapshots[0]).docs.find((d) => d.id === id))
  const data = { tx: s.db.cash[0].id, kind: 'Capture', event: 'E', amount: s.p.price }
  const ref = s.op('Match card event', data)
  assert.equal(s.op('Match card event', data), ref)
  assert.throws(() => s.op('Match card event', { ...data, kind: 'Refund', event: 'E2' }))
  s.op('Match card event', { ...data, kind: 'Settlement', event: 'E3' }, 'accounts')
  assert.equal(s.rows('gateway').length, 2)
})
import { matchRows } from '../src/commerce/advanced/sourcing.js'
test('G11–12 compare bids and dispute excess supplier units on partial delivery', () => {
  const s = setup(),
    a = {
      sku: s.p.id,
      supplier: s.db.suppliers[0].id,
      qty: 10,
      price: 100,
      terms: 30,
      minimum: 2,
      arrival: dateKey(3),
      expiry: dateKey(2),
      freight: 50,
    }
  s.op('Record bid', a)
  const id = s.op('Record bid', { ...a, price: 150 })
  assert.throws(() => s.op('Award bid', { id }))
  s.op('Award bid', { id, reason: 'Earlier delivery' })
  const po = s.doc(s.rows('bid')[0].po)
  s.post({ type: 'order', id: po.id })
  s.post({ type: 'receive', id: po.id, receipt: { [s.p.id]: 6 } })
  const bill = { line: po.id + '|' + s.p.id, bill: 'ABC', qty: 10, price: 150 }
  const ref = s.op('Match supplier bill', bill, 'accounts')
  assert.equal(s.rows('supplierBill')[0].variance, 4)
  assert.throws(() => s.op('Match supplier bill', bill))
  s.post({ type: 'receive', id: po.id, receipt: { [s.p.id]: 4 } })
  s.op('Recheck bill', { id: ref })
  assert.equal(matchRows(s.db).find((x) => x.po === po.id).billed, 10)
})
test('G13–15 reconcile landing charges, FIFO bin verification and short interbranch transfers', () => {
  const s = setup(),
    p = s.p
  s.op('Receive container', {
    code: 'X2',
    supplier: s.db.suppliers[0].id,
    lines: p.id + ',3,5,3\n' + s.db.products[1].id + ',2,3,2',
    basis: 'Weight',
    currency: 'USD',
    fx: 300,
    extras: 50000,
  })
  assert.deepEqual(
    s.rows('container')[0].lines.map((x) => x.share),
    [30000, 20000],
  )
  const lot = 'OPEN-' + p.id
  s.op('Locate lot', { id: lot, bin: 'B1' })
  assert.throws(() => s.op('Verify pick', { id: lot, bin: 'B2' }))
  s.op('Verify pick', { id: lot, bin: 'B1' })
  const destination = s.op('Add branch', { name: 'Matale', address: 'North', capital: 100 })
  const id = s.op('Dispatch transfer', { lot, source: 'HQ', destination, qty: 3 })
  s.op('Receive transfer', { id, qty: 2, note: 'Short' })
  assert.equal(s.db.branches[0].products[0].depot, 2)
  assert.equal(s.rows('transfer')[0].status, 'Short receipt')
  s.op('Receive transfer', { id, qty: 1 })
  assert.throws(() => s.op('Receive transfer', { id, qty: 1 }))
})
import { wheelSlots, affected } from '../src/commerce/advanced/service.js'
test('G16 recall holds remaining lots and traces sold invoices', () => {
  const s = setup(),
    doc = s.sale(),
    batch = 'OPEN-' + s.p.id
  const id = s.op('Recall batch', { batch, note: 'supplier' })
  assert.throws(() => s.sale(), /recall/)
  assert.ok(affected(s.db, batch).some((x) => x.id === doc))
  assert.throws(() => s.op('Close recall', { id, note: 'Release' }))
  for (const d of affected(s.db, batch))
    s.op('Log recall response', { id, doc: d.id, status: 'Checked', note: 'Inspected' })
  s.op('Close recall', { id, note: 'Supplier confirmed' })
  s.sale()
})
test('G17–20 dual fitment, engine-hour plans, partial warranty and job profit', () => {
  const s = setup(),
    party = s.party
  const v = s.op('Add vehicle', {
    name: 'TR1',
    size: s.p.size,
    model: 'Truck',
    party,
    axles: 2,
    measure: 'hours',
    meter: 20,
  })
  s.op('Wheel layout', { id: v, rear: 'Dual', spare: 'Yes' })
  assert.equal(wheelSlots(s.rows('vehicle')[0]).flat().length, 7)
  const id = s.op('Plan maintenance', { vehicle: v, task: 'Rotation', interval: 200 })
  s.op('Log maintenance', { id, meter: 225, note: 'Done' })
  assert.equal(s.rows('maintenance')[0].next, 425)
  const job = s.op('Book service', {
    vehicle: v,
    party,
    service: 'Fitting',
    mode: 'Workshop',
    location: 'HQ',
    visit: dateKey(),
  })
  s.op('Assign technician', { id: job, technician: 'A', slot: '09:30' })
  const part = s.op('Add workshop part', { name: 'Valve', cost: 4000, qty: 2 })
  s.op('Cost job', { id: job, part, qty: 1, bay: 'B', rate: 1500, hours: 2, travel: 0 })
  s.op('Complete job', { id: job, amount: 15000, note: 'Done' })
  assert.equal(s.rows('job')[0].costing.total, 7000)
  const unit = s.op('Register serial', {
    serial: 'QQ-1',
    batch: 'OPEN-' + s.p.id,
    dot: '1225',
    warranty: 400,
  })
  s.sale()
  const claim = s.op('Open claim', { unit, note: 'Wear' })
  s.op('Inspect claim', { id: claim, note: 'Review' })
  s.op('Partial award', { id: claim, cost: 100000, rate: 60, note: 'Agreement 1' })
  assert.equal(s.rows('claim')[0].award.customer, 40000)
  assert.throws(() => s.op('Close supplier claim', { id: claim, amount: 60001, note: 'Payment' }))
})
