import test from 'node:test'
import assert from 'node:assert/strict'
import { profile, seed, transact, dateKey } from '../src/commerce/domain.js'
import { storeData, priceFor } from '../src/commerce/suite/crm.js'
import { demand } from '../src/commerce/suite/management.js'
import { vendorReport, offerPrice, forecast } from '../src/commerce/care/commercial.js'
function setup() {
  let db = seed()
  const post = (a, id = 'admin') => {
    const r = transact(db, { id, role: profile[id].role }, a, dateKey())
    db = r.db
    return r.ref
  }
  const op = (op, a, who) => post({ ...a, op, type: 'operation' }, who)
  const p = db.products[0],
    sku = p.id,
    batch = 'OPEN-' + sku
  const supplier = db.suppliers[0].id
  op('Update batch details', { id: batch, supplier, dot: '1225', note: 'Review' })
  const sale = { sku, start: dateKey(), end: dateKey(5), rate: 10, weeks: 10, note: 'Approved' }
  return {
    get db() {
      return db
    },
    post,
    op,
    p,
    batch,
    supplier,
    sku,
    sale,
  }
}
test('Age offer reaches store and checkout, excludes new stock and expires without rewriting prices', () => {
  const s = setup(),
    day = dateKey()
  assert.throws(() => s.op('Schedule age offer', s.sale, 'stock'))
  const id = s.op('Schedule age offer', s.sale)
  assert.throws(() => s.op('Schedule age offer', s.sale))
  const listed = () => storeData(s.db, 'customer', day).products.find((p) => p.id === s.sku)
  const price = Math.round(s.p.price * 0.9)
  assert.equal(listed().price, price)
  assert.equal(priceFor(s.db, s.p, 'customer', dateKey(6)), s.p.price)
  const checkout = {
    ...s.db.customers[0],
    type: 'checkout',
    lines: [{ id: s.sku, qty: 1, price }],
    delivery: 'Delivery',
    area: 'Colombo',
    method: 'Pay on delivery',
  }
  s.post(checkout, 'customer')
  s.post({
    type: 'stock',
    direction: 'Add',
    id: s.sku,
    qty: 1,
    code: 'NewLot',
    place: 'shop',
    note: 'Other age',
  })
  assert.equal(listed().price, s.p.price)
  assert.throws(() => s.post(checkout, 'customer'), /price changed/)
  s.op('Review batch', { id: s.db.batches.find((x) => x.code === 'NewLot').id, action: 'Hold', note: 'Test' })
  assert.equal(listed().price, price)
  s.op('End age offer', { id, note: 'Done' })
  assert.equal(offerPrice(s.db, s.p, day), null)
})
test('Quality history scores each lot once and protects supplier identity', () => {
  const s = setup()
  const score = {
    batch: s.batch,
    supplier: s.supplier,
    quality: 60,
    delivery: 90,
    documents: 90,
    note: 'Inspection',
  }
  const report = () => vendorReport(s.db).find((r) => r.name === s.db.suppliers[0].name)
  assert.throws(() => s.op('Score supplier batch', { ...score, supplier: 'wrong' }))
  assert.throws(() => s.op('Score supplier batch', score, 'sales'))
  s.op('Score supplier batch', score, 'stock')
  assert.equal(report().grade, 80)
  s.op('Score supplier batch', { ...score, quality: 90 })
  assert.equal(report().grade, 90)
  assert.equal(report().sampled, 1)
})
test('Demand scenario respects category, seasonal classification, incoming units and prior-year net sales', () => {
  const s = setup(),
    p = s.db.products[0]
  p.season = 'Winter'
  const base = demand(s.db, dateKey(), 90, 30)
  const trend = () => forecast(s.db, dateKey(), base, 30, 'Winter', p.tyreGroup, 150)[0]
  assert.equal(trend().year, null)
  s.db.docs.push({
    id: 'prior',
    date: dateKey(-365),
    status: 'Completed',
    type: 'Sale',
    lines: [{ id: p.id, qty: 30 }],
  })
  s.db.returns.push({ doc: 'prior', sku: p.id, qty: 2, status: 'Approved' })
  const r = trend()
  assert.equal(r.year, 28)
  assert.equal(r.estimate, Math.ceil((r.sold / 3 + 28) * 0.75))
  assert.equal(r.order, Math.max(0, r.estimate + p.min - r.stock - r.onOrder))
  assert.deepEqual(forecast(s.db, dateKey(), base, 30, 'Winter', 'nonexistent', 120), [])
})
