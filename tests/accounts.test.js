import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, seed, transact, profile, permit, openBalance } from '../src/commerce/domain.js'
import { canOpen, canReadDoc } from '../src/commerce/access.js'
const actor = (id) => ({ id, role: id === 'agent' ? 'Agent' : profile[id]?.role || 'Customer' })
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
  assert.equal(taxRegister(db()).some(x=>x.ref===id),false)
  const invoice=post('operation',{op:'Match supplier bill',line:id+'|'+p.id,bill:'QA-TAX',qty:1,price:10000},'accounts')
  post('operation',{op:'Approve supplier invoice',id:invoice,note:'Independent check'})
  assert.equal(taxRegister(db()).find((x) => x.ref === id).kind, 'Input')
  assert.equal(bill([line], db().taxes, false, 1000).grand, 10800)
})
import { ledger, trial } from '../src/commerce/books.js'
test('paired ledger, maker-checker, journal P&L impact and closed period', () => {
  const { post, db } = setup()
  const j = {
    date: dateKey(-1),
    debit: 'Operating expenses',
    credit: 'Accrued expenses',
    note: 'Accrual',
    amount: 3000,
  }
  const id = post('journal', j, 'accounts'),
    base = profit(db(), j.date, j.date).net
  assert.throws(() => post('reviewJournal', { id, approve: true }, 'accounts'), /different/)
  post('period', { through: j.date })
  assert.throws(() => post('reviewJournal', { id, approve: true }), /closed/)
  assert.throws(() => post('journal', j, 'accounts'), /open posting/)
  post('period', { through: '' })
  post('reviewJournal', { id, approve: true })
  assert.throws(() => post('reviewJournal', { id, approve: true }))
  assert.equal(profit(db(), j.date, j.date).net, base - j.amount)
  const t = trial(ledger(db()))
  assert.equal(
    t.reduce((s, b) => s + b.debit - b.credit, 0),
    0,
  )
  assert.equal(t.find((b) => b.name === 'Accrued expenses').credit, 3000)
})
test('cash ledger reconciles advances, cancellations and approved returns', () => {
  const { post, db, checkout, p } = setup()
  const id = checkout({ method: 'Card demo' })
  post('cancelOrder', { id }, 'customer')
  activate(post, 'VAT', 18)
  const sale = post('Sale', { party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  const ref = post('return', { id: sale, sku: p.id, qty: 1, reason: 'Test' })
  post('resolve', { id: ref, approve: true, restock: true })
  const cash = trial(ledger(db())).find((x) => x.name === 'Cash & bank')
  assert.equal(
    cash.dr - cash.cr,
    db().cash.reduce((s, t) => s + t.amount, 0),
  )
})
import { terms, tracking, collectAtDoor, passport } from '../src/commerce/orders.js'
test('credit orders enforce limits and overdue blocks, handover never double collects', () => {
  const { checkout, doc, db, p, post } = setup()
  const policy = { id: 'customer', limit: p.price + db().settings.fee, days: 14, enabled: true }
  post('credit', policy, 'accounts')
  const id = checkout({ method: 'Credit', delivery: 'Delivery', area: 'Colombo', address: 'Sample' })
  assert.equal(terms(db(), 'customer', dateKey()).available, 0)
  assert.throws(() => checkout({ method: 'Credit' }), /Credit unavailable/)
  assert.equal(collectAtDoor(doc(id)), 0)
  for (const step of ['Accept', 'Prepare', 'Dispatch', 'Fail', 'Dispatch', 'Deliver'])
    post('route', { id, step, note: 'Test', collected: 0 })
  assert.deepEqual(
    doc(id).timeline.map((x) => x.label),
    [
      'Placed',
      'Confirmed',
      'Ready for dispatch',
      'Out for delivery',
      'Delivery attempted',
      'Out for delivery',
      'Delivered',
    ],
  )
  assert.equal(tracking(doc(id)), 'Delivered')
  assert.equal(doc(id).paid, 0)
  assert.equal(terms(db(), 'customer', dateKey(15)).overdue, true)
  post('paySale', { id, amount: doc(id).total, method: 'Cash' }, 'accounts')
  assert.equal(terms(db(), 'customer', dateKey()).available, policy.limit)
  assert.ok(passport(db(), doc(id).lines[0]).every((x) => !('cost' in x)))
  assert.throws(() => post('credit', policy, 'customer'))
})
test('bank transfer pickup remains unpaid until staff receipt, unlike card simulator', () => {
  const { checkout, doc, post } = setup()
  assert.throws(() => checkout({ method: 'Pay on delivery' }))
  assert.throws(() => checkout({ method: 'Transfer pending' }))
  const id = checkout({ method: 'Transfer pending', bankReference: 'TEST-1' })
  post('fulfil', { id })
  post('fulfil', { id })
  assert.throws(() => post('fulfil', { id }), /Verify/)
  post('paySale', { id, amount: doc(id).total, method: 'Bank transfer' }, 'accounts')
  post('fulfil', { id })
  assert.equal(tracking(doc(id)), 'Collected')
})
import { wallet, redeemLimit } from '../src/commerce/rewards.js'
test('points debit immediately, earn at settlement and unwind on cancellation and split returns', () => {
  const { p, db, checkout, post, doc } = setup(),
    member = () => wallet(db(), 'customer')
  const before = member().balance
  assert.ok(before >= 100)
  assert.throws(() => checkout({ redeem: before + 1 }))
  const id = checkout({ redeem: 100 })
  assert.equal(member().balance, before - 100)
  post('cancelOrder', { id }, 'customer')
  assert.equal(member().balance, before)
  activate(post, 'VAT', 18)
  const sale = checkout({ redeem: 101, lines: [{ id: p.id, price: p.price, qty: 2 }] })
  for (let i = 0; i < 2; i++) post('fulfil', { id: sale })
  assert.throws(() => post('fulfil', { id: sale }), /before pickup/)
  assert.equal(member().balance, before - 101)
  post('paySale', { id: sale, amount: doc(sale).total, method: 'Cash' }, 'accounts')
  assert.equal(member().balance, before - 101)
  post('fulfil', { id: sale })
  assert.equal(member().balance, before - 101 + doc(sale).earned)
  const total = doc(sale).total
  assert.ok(doc(sale).earned > 0)
  let refunded = 0
  for (let i = 0; i < 2; i++) {
    const r = post('return', { id: sale, sku: p.id, qty: 1, reason: 'Wrong size' })
    post('resolve', { id: r, approve: true, restock: true })
    refunded -= db().returns.find((x) => x.id === r).delta
  }
  assert.equal(refunded, total)
  assert.equal(member().balance, before)
})
test('benefit changes preserve existing point balances and award rates', () => {
  const { p, post, db, checkout, doc } = setup(),
    plan = { ...db().rewardPlan, silver: 1, gold: 2, goldBonus: 100, cap: 5 }
  assert.throws(() => post('rewardPlan', plan, 'sales'))
  post('rewardPlan', plan)
  const w = wallet(db(), 'customer')
  assert.equal(w.tier, 'Gold')
  assert.equal(redeemLimit(db(), w, 10000), 500)
  const id = checkout({ delivery: 'Delivery', area: 'Colombo', address: 'Test', method: 'Card demo' })
  assert.equal(doc(id).fee, 0)
  post('rewardPlan', { ...plan, active: false })
  for (const step of ['Accept', 'Prepare', 'Dispatch', 'Deliver'])
    post('route', { id, step, collected: 0, note: 'Test' })
  assert.equal(doc(id).earned, Math.floor(p.price / 50))
  assert.throws(() => checkout({ redeem: 100 }))
})

import { upgrade } from '../src/commerce/schema.js'
test('an older browser profile retains records on repeated upgrades without inventing awards', () => {
  const { db } = setup()
  const older = db()
  const saved = structuredClone(older.docs)
  for (const key of ['taxes', 'points', 'rewardPlan', 'credit', 'closedThrough', 'journals'])
    delete older[key]
  upgrade(older)
  const first = structuredClone(older)
  assert.deepEqual(upgrade(older), first)
  assert.deepEqual(older.docs, saved)
  assert.equal(wallet(older, 'customer').balance, 0)
  assert.ok(older.taxes.every((x) => !x.enabled))
})
test('a transfer memo cannot be mistaken for a stock posting in the ledger', () => {
  const { db, post, p } = setup()
  const before = ledger(db())
  post('move', { id: p.id, qty: 1, place: p.shop ? 'shop' : 'depot', note: 'Opening stock' })
  assert.deepEqual(ledger(db()), before)
})

test('delivery by bank transfer requires cleared bank receipts and never tells the agent to collect cash', () => {
  const { post, db, checkout, doc } = setup()
  const id = checkout({
    method: 'Transfer pending',
    bankReference: 'DEMO-TRF-9',
    delivery: 'Delivery',
    area: 'Colombo',
    address: 'Example address',
  })
  const total = doc(id).total
  for (const step of ['Accept', 'Prepare', 'Dispatch']) post('route', { id, step }, 'agent')
  const deliver = () => post('route', { id, step: 'Deliver', note: 'Demo proof', collected: 0 }, 'agent')
  assert.equal(collectAtDoor(doc(id)), 0)
  assert.throws(deliver, /verify/)
  assert.throws(() => post('paySale', { id, amount: total, method: 'Bank transfer' }, 'sales'), /Accounts/)
  for (const method of ['Cash', 'Card demo', 'Cheque'])
    assert.throws(() => post('paySale', { id, amount: total, method }, 'accounts'), /bank transfer/)
  assert.throws(
    () => post('tenderSettings', { ...db().tenders, receipts: ['Cash'] }),
    /bank transfer receipts/,
  )
  post('paySale', { id, amount: 2000, method: 'Bank transfer' }, 'accounts')
  assert.throws(deliver, /verify/)
  post('tenderSettings', {
    ...db().tenders,
    receipts: ['Cash'],
    online: ['Pay on delivery', 'Pay on pickup'],
  })
  post('paySale', { id, amount: total - 2000, method: 'Bank transfer' }, 'admin')
  deliver()
  assert.equal(doc(id).status, 'Completed')
  assert.deepEqual(
    db()
      .cash.filter((c) => c.ref === id)
      .map((c) => c.method),
    ['Bank transfer', 'Bank transfer'],
  )
  assert.equal(doc(id).paid, total)
})

test('pickup credit records the exception, rechecks terms, and never posts a receipt', () => {
  const { checkout, doc, db, post } = setup()
  const id = checkout()
  const approval = { id, balance: 128000, reason: 'Fleet terms agreed' }
  assert.throws(() => post('pickupCredit', approval), /ready/)
  post('fulfil', { id })
  post('fulfil', { id })
  post('paySale', { id, amount: 10000, method: 'Cash' })
  const receipts = db().cash.length
  assert.throws(() => post('pickupCredit', approval, 'sales'), /permitted/)
  assert.throws(() => post('pickupCredit', { ...approval, reason: ' ' }), /required/)
  assert.throws(() => post('pickupCredit', { ...approval, balance: 138000 }), /changed/)
  post('credit', { id: 'customer', limit: 127999, enabled: true, days: 10 })
  assert.throws(() => post('pickupCredit', approval), /limit/)
  post('credit', { id: 'customer', limit: 128000, enabled: true, days: 10 })
  post('pickupCredit', approval, 'accounts')
  assert.equal(doc(id).pickupApproval.user, 'accounts')
  assert.equal(doc(id).originalMethod, 'Pay on pickup')
  assert.equal(doc(id).dueDate, dateKey(10))
  assert.equal(terms(db(), 'customer', dateKey()).available, 0)
  assert.throws(() => post('pickupCredit', approval))
  assert.throws(() => post('fulfil', { id }, 'sales', dateKey(11)), /overdue/)
  post('fulfil', { id }, 'sales')
  assert.equal(doc(id).status, 'Completed')
  assert.equal(openBalance(doc(id)), 128000)
  assert.equal(db().cash.length, receipts)
})

test('pending cheques cannot release cash pickups or be converted to credit', () => {
  const { checkout, doc, db, post } = setup()
  const id = checkout()
  post('fulfil', { id })
  post('fulfil', { id })
  post('paySale', {
    id,
    amount: doc(id).total,
    method: 'Cheque',
    bank: 'Demo',
    chequeNo: '9999',
    due: dateKey(),
  })
  const cheque = db().cheques[0].id
  assert.throws(() => post('pickupCredit', { id, reason: 'test', balance: doc(id).total }), /cheque/)
  post('cheque', { id: cheque, status: 'Deposited' })
  assert.throws(() => post('fulfil', { id }), /pickup/)
  post('cheque', { id: cheque, status: 'Cleared' })
  post('fulfil', { id })
  assert.equal(openBalance(doc(id)), 0)
})

test('legacy tender switches cannot bypass shared limits for sales, checkout or quote conversion', () => {
  const { checkout, p, db, post, doc } = setup()
  post('tenderSettings', { ...db().tenders, checkCounterCredit: false })
  post('credit', { id: 'customer', limit: 100000, days: 10, enabled: true })
  const line = { id: p.id, qty: 1, price: 85000 }
  const invoice = post('Sale', { party: 'customer', lines: [line], method: 'On account' })
  const balance = { party: 'customer', lines: [{ ...line, price: 20000 }] }
  const id = post('Quote', { ...balance, expiry: dateKey(40) })
  assert.throws(() => post('convert', { id, method: 'On account' }), /limit/)
  assert.throws(() => post('Sale', { ...balance, method: 'On account' }), /limit/)
  assert.throws(() => checkout({ method: 'Credit' }), /limit/)
  assert.equal(doc(id).status, 'Open')
  post('paySale', { id: invoice, amount: 5000, method: 'Cash' })
  assert.throws(() => post('convert', { id, method: 'On account' }, 'sales', dateKey(11)), /Credit/)
  const converted = post('convert', { id, method: 'On account' }, 'sales')
  assert.equal(doc(converted).dueDate, dateKey(10))
  assert.equal(terms(db(), 'customer', dateKey()).available, 0)
})
