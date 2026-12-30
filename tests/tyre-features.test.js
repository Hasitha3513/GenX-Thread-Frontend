import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile, dateKey, stock } from '../src/commerce/domain.js'
import { upgrade } from '../src/commerce/schema.js'
import { storeData, free } from '../src/commerce/suite/crm.js'
import { records } from '../src/commerce/suite/core.js'
import { groupPath, belongs, visibleGroup, defaultCategories, lineage } from '../src/tyreProfile.js'
import { catalogue, filterMatches, finderOptions } from '../src/catalogue.js'

function session() {
  let db = seed()
  const post = (a, id = 'admin') => {
    const r = transact(db, { id, role: profile[id].role }, a, dateKey())
    db = r.db
    return r.ref
  }
  const op = (op, data, id) => post({ ...data, type: 'operation', op }, id)
  const category = (name, parent = '', visible = 'Show', id) =>
    op('Save tyre category', { name, parent, visible, id })
  const product = {
    type: 'product',
    brand: 'QA',
    name: 'Glacier',
    category: 'Cars',
    tyreGroup: 'light-0',
    size: '190/60R15',
    construction: 'Radial',
    active: true,
    qty: 2,
    min: 1,
    price: 5000,
    cost: 3600,
    season: 'Winter',
    tread: 'Rib-Lug',
    specSource: 'Sample supplier sheet',
    depth: '14.5',
    loadIndex: '112',
    speedSymbol: 't',
    layout: 'Directional',
  }
  const find = (id) => db.products.find((p) => p.id === id)
  const shop = (id) => storeData(db, 'customer', dateKey()).products.find((p) => p.id === id)
  return {
    get db() {
      return db
    },
    post,
    op,
    category,
    find,
    shop,
    product,
  }
}

test('Upgrade preserves stock, initializes old branch data and retains categories on next upgrade', () => {
  const { db } = session(),
    p = db.products[0],
    qty = stock(p)
  delete db.tyreCategories
  delete p.tyreGroup
  db.branches = [{ branchId: 'test', products: [{ ...p }] }]
  upgrade(db)
  assert.equal(defaultCategories().length, 40)
  assert.ok(p.tyreGroup)
  assert.equal(db.branches[0].products[0].tyreGroup, p.tyreGroup)
  db.tyreCategories[0].name = 'Solo'
  upgrade(db)
  assert.equal(db.tyreCategories[0].name, 'Solo')
  assert.notEqual(db.branches[0].tyreCategories[0].name, 'Solo')
  assert.equal(stock(p), qty)
})

test('Category editor prevents cycles, excessive depth, duplicate siblings and removal of used groups', () => {
  const s = session()
  const root = s.category('Custom'),
    child = s.category('Street', root)
  assert.throws(() => s.category(' street ', root), /already exists/)
  assert.throws(() => s.category('Moved', child, 'Show', root), /loops/)
  assert.throws(() => s.op('Remove tyre category', { id: root }), /Move/)
  const level5 = s.category('E', s.category('D', s.category('C', child)))
  assert.equal(lineage(s.db, level5).length, 5)
  assert.throws(() => s.category('F', level5), /levels/)
  assert.throws(() => s.op('Save tyre category', { name: 'XX', visible: 'Show' }, 'stock'))
  s.op('Remove tyre category', { id: level5 })
  assert.equal(lineage(s.db, level5).length, 0)
})

test('Bulk assignment, store visibility and checkout of a stale cart respect ancestry and preserve ERP history', () => {
  const s = session(),
    skus = s.db.products.slice(0, 2).map((p) => p.id),
    id = skus[0]
  const root = s.category('Custom'),
    tyreGroup = s.category('Street', root),
    docs = s.db.docs.length
  const assign = { skus, tyreGroup }
  assert.throws(() => s.op('Assign tyre category', assign, 'sales'))
  s.op('Assign tyre category', assign, 'stock')
  assert.throws(() => s.op('Remove tyre category', { id: tyreGroup }), /Move/)
  for (const sku of skus) assert.ok(belongs(s.db, s.find(sku), root))
  assert.equal(groupPath(s.db, s.find(id)), 'Custom / Street')
  const before = s.shop(id)
  assert.ok(before.active)
  s.category('Custom', '', 'Hide', root)
  assert.equal(s.shop(id).active, false)
  assert.equal(s.find(id).active, true)
  assert.throws(
    () =>
      s.post(
        {
          ...s.db.customers[0],
          type: 'checkout',
          lines: [{ id, qty: 1, price: before.price }],
          delivery: 'Delivery',
          area: 'Colombo',
          method: 'Credit',
        },
        'customer',
      ),
    /hidden/,
  )
  s.category('Renamed', '', 'Show', root)
  assert.ok(visibleGroup(s.db, s.find(id)))
  assert.deepEqual(s.shop(id), before)
  assert.equal(s.db.docs.length, docs)
  assert.equal(records(s.db, 'categoryAssignment')[0].changes.length, 2)
})

test('New seasonal stock requires a source and becomes discoverable by model, size and pattern', () => {
  const s = session()
  for (const bad of [
    { specSource: '' },
    { depth: '0' },
    { tyreGroup: 'missing' },
    { speedSymbol: 'XXXX' },
    { loadIndex: 'text' },
    { season: 'Rainy' },
    { tread: 'bad' },
  ])
    assert.throws(() => s.post({ ...s.product, ...bad }))
  const id = s.post(s.product),
    p = s.shop(id)
  assert.equal(p.speedSymbol, 'T')
  assert.equal(stock(p), 2)
  assert.equal(filterMatches({ season: 'Winter', tread: 'Rib-Lug', q: 'Glacier' }, [p]).length, 1)
  assert.deepEqual(finderOptions({ season: 'Winter' }, [p]).sizes, [p.size])
  assert.equal(filterMatches({ tread: 'Rock' }, [p]).length, 0)
  assert.ok(filterMatches({ season: 'Summer' }).length)
  assert.ok(filterMatches({ season: 'All-season' }).every((p) => p.reference))
  assert.ok(catalogue.every((p) => visibleGroup({}, p)))
})

test('Batch receipt enforces manufacture dates and keeps quantity on hand during a hold', () => {
  const s = session(),
    id = s.post(s.product)
  const receive = {
    type: 'stock',
    direction: 'Add',
    place: 'depot',
    id,
    qty: 3,
    code: 'LOT1',
    note: 'Shipment',
    dot: '1225',
    supplier: s.db.suppliers[0].id,
    bin: 'a',
    origin: 'Sri Lanka',
  }
  for (const dot of ['5425', '0099', '1299']) assert.throws(() => s.post({ ...receive, dot }))
  s.post(receive, 'stock')
  const b = s.db.batches.find((x) => x.code === 'LOT1')
  assert.equal(b.bin, 'A')
  assert.equal(b.origin, 'Sri Lanka')
  assert.equal(free(s.db, s.find(id), dateKey()), 5)
  const review = (action, who) => s.op('Review batch', { id: b.id, action, note: 'Sample inspection' }, who)
  review('Hold', 'stock')
  assert.equal(stock(s.find(id)), 5)
  assert.equal(stock(s.shop(id)), 2)
  assert.throws(() => review('Release', 'stock'), /Manager/)
  assert.throws(() => s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id, qty: 3 }] }))
  assert.throws(() => s.post({ ...receive, direction: 'Remove', batchId: b.id, qty: 1 }))
  review('Release')
  assert.equal(stock(s.shop(id)), 5)
  s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id, qty: 3 }] })
  assert.equal(stock(s.shop(id)), 2)
  assert.equal(records(s.db, 'batchReview').length, 2)
})

test('Serial DOT must agree with lot and quality release cannot release a recall', () => {
  const s = session(),
    p = s.db.products[0],
    id = 'OPEN-' + p.id
  s.op('Update batch details', { id, dot: '1225', bin: 'S1', note: 'Inspected' })
  const serial = { serial: 'TYREQA1', batch: id, dot: '1125', warranty: 365 }
  assert.throws(() => s.op('Register serial', serial))
  s.op('Register serial', { ...serial, dot: '1225' })
  assert.throws(() => s.op('Update batch details', { id, dot: '1125', note: 'Conflict' }))
  s.op('Review batch', { id, action: 'Hold', note: 'Testing' })
  s.op('Recall batch', { batch: id, note: 'Demo recall' })
  s.op('Review batch', { id, action: 'Release', note: 'QA closed' })
  assert.equal(stock(s.shop(p.id)), 0)
})

test('Quality hold also prevents fitment and transfers and re-enables fitting after sign-off', () => {
  const s = session(),
    p = s.db.products[0],
    batch = 'OPEN-' + p.id
  const unit = s.op('Register serial', { serial: 'QAFIT01', batch, dot: '1225', warranty: 365 })
  const vehicle = s.op('Add vehicle', {
    name: 'Truck 1',
    size: p.size,
    model: 'Truck',
    party: 'customer',
    axles: 2,
    measure: 'hours',
    meter: 10,
  })
  const destination = s.op('Add branch', { name: 'Garage', address: 'Sample', capital: 0 })
  s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  const fit = () => s.op('Fit tyre', { unit, vehicle, position: '1L' })
  s.op('Review batch', { action: 'Hold', id: batch, note: 'test' })
  assert.throws(fit, /quality hold/)
  assert.throws(() => s.op('Dispatch transfer', { lot: batch, source: 'HQ', destination, qty: 1 }))
  s.op('Review batch', { action: 'Release', id: batch, note: 'Inspected' })
  assert.ok(fit())
})
