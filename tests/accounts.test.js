import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, seed, transact, profile, permit, openBalance } from '../src/commerce/domain.js'
import { canOpen, canReadDoc } from '../src/commerce/access.js'
const actor = (id) => ({ id, role: profile[id]?.role || 'Customer' })
function setup() {
  let db = seed()
  const post = (type, data = {}, who = 'admin', day = dateKey()) => {
    const result = transact(db, actor(who), { ...data, type }, day)
    db = result.db
    return result.ref
  }
  const p = db.products[0]
  const checkout = (data = {}) =>
    post(
      'checkout',
      {
        name: 'Test',
        phone: '077 000 0011',
        delivery: 'Pickup',
        method: 'Pay on pickup',
        lines: [{ id: p.id, qty: 1, price: p.price }],
        ...data,
      },
      'customer',
    )
  return { post, db: () => db, doc: (id) => db.docs.find((d) => d.id === id), p, checkout }
}
test('accounts scope and per-record visibility are independent of sidebar links', () => {
  const { post, db } = setup()
  const sale = db().docs.find((d) => d.type === 'Sale' && d.party === 'customer'),
    po = db().docs.find((d) => d.type === 'Purchase')
  assert.ok(canOpen('Accounts', 'finance') && canReadDoc(actor('accounts'), po))
  assert.ok(!canOpen('Accounts', 'settings') && !canOpen('Accounts', 'offers'))
  assert.ok(!canReadDoc(actor('stock'), sale) && !canReadDoc(actor('sales'), po))
  assert.ok(canReadDoc(actor('customer'), sale) && !canReadDoc(actor('google-test'), sale))
  for (const type of ['Sale', 'stock', 'product', 'assign', 'agent', 'settings', 'payout', 'taxRule'])
    assert.throws(() => post(type, {}, 'accounts'), /permitted/)
  assert.ok(!permit(actor('admin'), 'unknown') && !permit({ id: 'xx', role: 'toString' }, 'entry'))
  post(
    'entry',
    { note: 'Sample', direction: 'Expense', amount: 100, method: 'Cash', category: 'Test' },
    'accounts',
  )
})
