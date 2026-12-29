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
import { taxRegister, bill } from '../src/commerce/billing.js'
import { profit } from '../src/commerce/profit.js'
function activate(post, id, rate, base = 100) {
  return post('taxRule', { id, name: id, rate, base, enabled: true })
}
test('tax snapshots, levy treatment, whole-LKR split returns and non-retroactive rule edits', () => {
  const { p, post, doc, db } = setup()
  activate(post, 'VAT', 18)
  activate(post, 'SSCL', 2.5, 50)
  const before = profit(db(), dateKey(), dateKey()).net
  const id = post('Sale', { party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 3, price: 1003 }] })
  const invoice = doc(id)
  assert.equal(invoice.total, 3009 + 542)
  assert.equal(invoice.bill.levy, 38)
  assert.equal(profit(db(), dateKey(), dateKey()).net - before, 3009 - 38 - invoice.lines[0].issueCost)
  activate(post, 'VAT', 15)
  assert.equal(doc(id).bill.tax, 542)
  for (let i = 0; i < 3; i++) {
    const r = post('return', { id, sku: p.id, qty: 1, reason: 'Wrong fit' })
    post('resolve', { id: r, approve: true, restock: true })
  }
  assert.equal(profit(db(), dateKey(), dateKey()).net, before)
  assert.equal(
    taxRegister(db()).reduce((s, r) => s + r.amount, 0),
    0,
  )
  assert.throws(() => activate(post, 'SVAT', 5), /read-only/)
  assert.throws(() => post('taxRule', { name: 's vat', kind: 'Sale', rate: 4, base: 100 }), /unique/)
})
test('custom tax scope, quote conversion, PO input and invalid checkout totals', () => {
  const { p, post, db, doc, checkout } = setup()
  const line = { id: p.id, qty: 1, price: 10000 }
  post('taxRule', { name: 'Sample', kind: 'Sale', rate: 2, base: 100, enabled: true })
  const quote = post('Quote', { party: 'customer', expiry: dateKey(1), lines: [line] })
  activate(post, 'VAT', 18)
  assert.equal(doc(post('convert', { id: quote, method: 'Cash' })).total, 10200)
  assert.throws(() => checkout({ expectedTotal: p.price }), /total changed/)
  const id = post('Purchase', { party: db().suppliers[0].id, lines: [line] })
  post('order', { id })
  post('receive', { id, receipt: { [p.id]: 1 } })
  assert.equal(doc(id).total, 11800)
  assert.equal(taxRegister(db()).find((x) => x.ref === id).kind, 'Input')
  assert.equal(bill([line], db().taxes, false, 1000).grand, 10800)
})
