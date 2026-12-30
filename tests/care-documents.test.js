import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, seed, transact, profile } from '../src/commerce/domain.js'
import { latestSpin, manufacturerDocs } from '../src/commerce/care/resources.js'
test('Only manager may publish checked labels, untrusted links and blank classes fail', () => {
  let db = seed()
  const op = (op, data, id = 'admin') => {
    const r = transact(db, { id, role: profile[id].role }, { type: 'operation', op, ...data }, dateKey())
    db = r.db
    return r.ref
  }
  const sku = db.products[0].id
  const d = {
    sku,
    docType: 'Tyre label',
    link: 'https://example.org/spec',
    title: 'Test',
    verified: dateKey(),
    noise: 70,
    grip: 'A',
    efficiency: 'B',
  }
  for (const x of [{ noise: '' }, { grip: 'AA' }, { link: 'javascript:alert(0)' }, { verified: dateKey(5) }])
    assert.throws(() => op('Publish tyre document', { ...d, ...x }))
  assert.throws(() => op('Publish tyre document', d, 'stock'))
  const id = op('Publish tyre document', d)
  assert.equal(manufacturerDocs(db, sku)[0].noise, 70)
  op('Withdraw document', { id })
  assert.equal(manufacturerDocs(db, sku).length, 0)
  const frame = { sku, count: 36, key: crypto.randomUUID() }
  const first = op('Publish turntable', frame)
  const second = op('Publish turntable', { ...frame, key: crypto.randomUUID() })
  assert.throws(() => op('Remove turntable', { id: first }))
  assert.equal(latestSpin(db, sku).id, second)
  op('Remove turntable', { id: second })
  assert.equal(latestSpin(db, sku), undefined)
})
