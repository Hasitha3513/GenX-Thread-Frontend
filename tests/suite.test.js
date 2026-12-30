import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile, dateKey, openBalance, stock } from '../src/commerce/domain.js'
import {
  drawer,
  expectedCash,
  unmatched,
  supplierLedger,
  received,
  collections,
  handed,
} from '../src/commerce/suite/counter.js'
import { records } from '../src/commerce/suite/core.js'
function scenario() {
  let db = seed()
  const post = (a, id = 'admin', day) => {
    const result = transact(db, { id, ...profile[id] }, a, day)
    db = result.db
    return result.ref
  }
  const op = (op, data = {}, id, day) => post({ ...data, type: 'operation', op }, id, day)
  return {
    op,
    post,
    get db() {
      return db
    },
  }
}
test('Held POS bill settles once, split tenders reconcile the till, review restricted', () => {
  const s = scenario(),
    p = s.db.products[0],
    data = { party: 'customer', lines: [{ id: p.id, qty: 1 }] }
  const hold = s.op('Hold bill', data, 'sales')
  const sale = { ...data, hold, payments: { Cash: 100, 'Bank transfer': p.price - 100 } }
  assert.throws(() => s.op('POS sale', sale, 'sales'), /till/)
  const id = s.op('Open till', { float: 500 }, 'sales')
  assert.throws(() => s.op('POS sale', { ...sale, payments: { Cash: 100 } }, 'sales'), /total/)
  const bill = s.op('POS sale', sale, 'sales')
  assert.equal(s.db.cash.filter((c) => c.ref === bill).length, 2)
  assert.equal(expectedCash(s.db, drawer(s.db, 'sales')), 600)
  assert.throws(() => s.op('POS sale', sale, 'sales'), /Held/)
  s.op('Close till', { id, counted: 500, note: 'Recount' }, 'sales')
  assert.throws(() => s.op('Accept variance', { id }, 'sales'))
  s.op('Accept variance', { id })
  assert.equal(records(s.db, 'shift')[0].status, 'Reviewed')
})
test('Bank statement import is atomic, reference matches are reversible and unique', () => {
  const s = scenario(),
    c = unmatched(s.db)[0],
    csv = [c.date, c.id, c.amount].join(',')
  s.op('Import statement', { csv }, 'accounts')
  assert.equal(records(s.db, 'bank')[0].tx, c.id)
  assert.throws(() => s.op('Import statement', { csv }), /Duplicate/)
  const id = records(s.db, 'bank')[0].id
  s.op('Undo match', { id })
  s.op('Match bank row', { id, tx: c.id })
  assert.throws(() => s.op('Import statement', { csv }, 'sales'))
})
test('Supplier credit removes the actual lot and updates the PO and ledger', () => {
  const s = scenario(),
    d = received(s.db)[0],
    b = s.db.batches.find((x) => x.ref === d.id)
  s.op('Supplier return', { batch: b.id, place: 'depot', qty: 1, reason: 'Size' })
  assert.equal(supplierLedger(s.db, d.party).at(-1).balance, openBalance(d) - b.cost)
  assert.equal(s.db.batches.find((x) => x.id === b.id).depot, b.depot - 1)
})
test('Partial COD handovers cannot double count income', () => {
  const s = scenario(),
    d = s.db.docs.find((x) => x.delivery === 'Delivery')
  for (const step of ['Accept', 'Prepare', 'Dispatch', 'Deliver'])
    s.post({ type: 'route', id: d.id, step, collected: d.total, note: 'signed' })
  const id = collections(s.db)[0].id,
    n = s.db.cash.length
  s.op('Receive COD', { id, amount: 500, note: 'A' })
  assert.throws(() => s.op('Receive COD', { id, amount: d.total, note: 'B' }))
  s.op('Receive COD', { id, amount: d.total - 500, note: 'B' })
  assert.equal(handed(s.db, id), d.total)
  assert.equal(s.db.cash.length, n)
})
import { dotDate, landed } from '../src/commerce/suite/stock.js'
function tagged(s, p = s.db.products[0], serial = 'TYRE-1') {
  return s.op('Register serial', { batch: 'OPEN-' + p.id, serial, dot: '1225', warranty: 365 }, 'stock')
}
function issued(s) {
  const p = s.db.products[0],
    unit = tagged(s)
  s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  return unit
}
test('DOT and issuance follow FIFO. Claims require inspection and a matching replacement', () => {
  const s = scenario(),
    unit = issued(s)
  assert.equal(records(s.db, 'unit')[0].invoice, s.db.docs[0].id)
  assert.throws(() => tagged(s), /distinct/)
  assert.throws(() => dotDate('5425'))
  const id = s.op('Open claim', { unit, note: 'Sidewall' }, 'customer')
  assert.throws(() => s.op('Claim decision', { id, approve: true }))
  s.op('Inspect claim', { id, note: 'verified' }, 'stock')
  const replacement = tagged(s, s.db.products[0], 'TYRE-2')
  s.op('Claim decision', { id, approve: true, replacement, note: 'reviewed' })
  s.op('Close supplier claim', { id, amount: 200, note: 'ABC' })
  assert.equal(s.db.cash[0].amount, 200)
  assert.equal(records(s.db, 'unit')[1].status, 'Replaced')
})
test('Counts apply once after review and reject stale stock', () => {
  const s = scenario(),
    p = s.db.products[0],
    data = { sku: p.id, place: 'shop', count: p.shop + 1, note: 'A' }
  const id = s.op('Submit count', data, 'stock')
  assert.throws(() => s.op('Review count', { id, approve: true }, 'stock'))
  s.op('Review count', { id, approve: true })
  assert.equal(s.db.products[0].shop, p.shop + 1)
  assert.throws(() => s.op('Review count', { id, approve: true }))
  const newer = s.op('Submit count', { ...data, count: 0 })
  s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  assert.throws(() => s.op('Review count', { id: newer, approve: true }), /changed/)
})
test('Standalone import updates lot value and bank once', () => {
  const s = scenario(),
    p = s.db.products[0],
    data = {
      qty: 8,
      foreign: 100,
      fx: 300,
      freight: 600,
      duty: 100,
      clearing: 100,
      currency: 'USD',
      code: 'SEA01',
      sku: p.id,
      supplier: s.db.suppliers[0].id,
    }
  s.op('Receive import', data)
  assert.equal(landed(data).cost, 30100)
  assert.equal(s.db.batches.at(-1).cost, 30100)
  assert.equal(s.db.cash[0].amount, -240800)
  assert.throws(() => s.op('Receive import', data))
})
import { sheet, payables, forecast, contribution } from '../src/commerce/suite/finance.js'
import { statement } from '../src/commerce/statements.js'
import { ledger } from '../src/commerce/books.js'
test('Credit return offsets receivables without a fictitious refund', () => {
  const s = scenario(),
    p = s.db.products[0],
    n = s.db.cash.length
  const id = s.post({ type: 'Sale', party: 'customer', lines: [{ id: p.id, qty: 2 }], method: 'On account' })
  const r = s.post({ type: 'return', id, qty: 1, sku: p.id, reason: 'Size' }, 'sales')
  s.post({ type: 'resolve', id: r, approve: true, restock: true })
  assert.equal(s.db.cash.length, n)
  assert.equal(openBalance(s.db.docs[0]), p.price)
  assert.equal(s.db.returns[0].credit, p.price)
  assert.equal(ledger(s.db).find((x) => x.ref === r && x.credit === 'Trade receivables').amount, p.price)
})
test('Expense and discount review queues revalidate and post exactly once', () => {
  const s = scenario(),
    p = s.db.products[0],
    n = s.db.docs.length
  s.op('Set limits', { margin: 15, expense: 1000, purchase: 0, terms: 30 })
  const id = s.post(
    { type: 'Sale', party: 'customer', lines: [{ id: p.id, qty: 1, price: p.cost }], method: 'Cash' },
    'sales',
  )
  assert.equal(s.db.docs.length, n)
  assert.throws(() => s.op('Review request', { id, approve: true }, 'sales'))
  s.op('Review request', { id, approve: true })
  assert.equal(s.db.docs.length, n + 1)
  assert.throws(() => s.op('Review request', { id, approve: true }))
  const ex = s.post(
    {
      type: 'entry',
      amount: 2000,
      method: 'Cash',
      category: 'Transport',
      direction: 'Expense',
      note: 'test',
    },
    'accounts',
  )
  s.op('Review request', { id: ex, approve: false })
  assert.notEqual(s.db.cash[0].amount, -2000)
})
test('Asset, opening, cash plan and fiscal snapshot carry through balance sheet', () => {
  const s = scenario()
  s.op('Opening balance', {
    asOf: dateKey(-50),
    debit: 'Cash & bank',
    credit: 'Owner equity',
    amount: 500000,
    note: 'Start',
  })
  const id = s.op('Register asset', {
    name: 'Press',
    category: 'Equipment',
    value: 120000,
    months: 12,
    residual: 0,
  })
  s.op('Depreciate', { id })
  assert.throws(() => s.op('Depreciate', { id }))
  const { totals } = sheet(s.db)
  assert.equal(totals.Assets, totals.Liabilities + totals.Equity)
  assert.ok(payables(s.db, dateKey()).length)
  assert.ok(contribution(s.db, 'Brand').length)
  s.op('Plan cash flow', { direction: 'Out', due: dateKey(10), note: 'Rent', amount: 5000 })
  assert.equal(forecast(s.db, dateKey(), 30).scheduled, -5000)
  s.op('Close year', { through: dateKey(-1), note: 'Checked' })
  assert.throws(() => s.post({ type: 'period', through: '' }))
})
import { lifetime } from '../src/commerce/suite/garage.js'
test('Fitment, meter readings, removal and retreading preserve tyre lifetime', () => {
  const s = scenario(),
    unit = issued(s),
    p = s.db.products[0]
  const vehicle = s.op(
    'Add vehicle',
    { name: 'HM07', model: 'Loader', size: p.size, axles: 2, meter: 1120, measure: 'hours' },
    'customer',
  )
  const fit = s.op('Fit tyre', { unit, vehicle, position: '1L' })
  assert.throws(() => s.op('Fit tyre', { unit, vehicle, position: '2L' }))
  assert.throws(() => s.op('Record work', { unit, service: 'Retread', cost: 500, note: 'R1' }))
  s.op('Inspect tyre', { unit, depth: 6, pressure: 32, condition: 'Monitor', note: 'OK' })
  s.op('Update meter', { id: vehicle, meter: 1220 }, 'customer')
  s.op('Remove tyre', { id: fit, note: 'Scheduled' })
  s.op('Record work', { unit, service: 'Retread', cost: 500, note: 'R1' })
  const life = lifetime(s.db, records(s.db, 'unit')[0])
  assert.equal(life.hours, 100)
  assert.equal(life.cost, p.price + 500)
})
test('Mobile job completion posts cash once and buyback reduces a single POS sale', () => {
  const s = scenario(),
    p = s.db.products[0],
    party = 'customer'
  const vehicle = s.op('Add vehicle', {
    party,
    name: 'LORRY',
    model: 'Truck',
    size: p.size,
    axles: 2,
    meter: 0,
    measure: 'km',
  })
  const id = s.op(
    'Book service',
    { vehicle, service: 'Fitting', location: 'Kandy', mode: 'Mobile', visit: dateKey() },
    'customer',
  )
  s.op('Assign technician', { id, technician: 'Sam', slot: '14:00' })
  s.op('Complete job', { id, amount: 5000, note: 'Completed' })
  assert.throws(() => s.op('Complete job', { id, amount: 5000, note: 'Completed' }))
  assert.equal(s.db.cash[0].amount, 5000)
  const buyback = s.op('Issue buyback', { party, serial: 'ABC', note: 'Worn', value: 1000 })
  s.op('Open till', { float: 100 })
  const sale = { party, lines: [{ id: p.id, qty: 1 }], payments: { Cash: p.price - 1000 }, buyback }
  s.op('POS sale', sale)
  assert.equal(s.db.docs[0].total, p.price - 1000)
  assert.throws(() => s.op('POS sale', sale))
})
import { free, priceFor, reminders, storeData } from '../src/commerce/suite/crm.js'
import { t } from '../src/commerce/suite/locale.js'
test('Reserved stock blocks unrelated sales but quotation conversion consumes its own hold', () => {
  const s = scenario(),
    q = s.db.docs.find((d) => d.type === 'Quote'),
    id = q.id,
    p = s.db.products.find((x) => x.id === q.lines[0].id)
  s.op('Reserve stock', { id, until: q.expiry })
  assert.equal(free(s.db, p, dateKey()), stock(p) - q.lines[0].qty)
  assert.throws(
    () => s.post({ type: 'Sale', method: 'Cash', party: 'customer', lines: [{ id: p.id, qty: stock(p) }] }),
    /reserved/,
  )
  s.post({ type: 'convert', id, method: 'Cash' })
  assert.equal(free(s.db, p, dateKey()), stock(p))
})
test('Dealer pricing, date-limited contracts and checkout use the same price', () => {
  const s = scenario(),
    p = s.db.products[0],
    party = 'customer',
    sku = p.id
  s.op('Dealer terms', { party, rate: 5, target: 220000 })
  s.op('Set contract', { party, sku, price: 1000, until: dateKey() })
  assert.equal(storeData(s.db, party, dateKey()).products[0].price, 1000)
  assert.equal(priceFor(s.db, p, party, dateKey(1)), Math.round(p.price * 0.95))
  const data = {
    type: 'checkout',
    method: 'Pay on pickup',
    delivery: 'Pickup',
    name: 'Test',
    phone: '0771234567',
    lines: [{ id: sku, qty: 1, price: p.price }],
  }
  assert.throws(() => s.post(data, 'customer'), /price/)
  data.lines[0].price = 1000
  s.post(data, 'customer')
  assert.equal(s.db.docs[0].total, 1000)
  assert.equal(t('Checkout', 'si'), 'ඇණවුම සම්පූර්ණ කරන්න')
  assert.equal(t('Delivery', 'ta'), 'விநியோகம்')
})
test('Corporate buyers require a different approver for company prices', () => {
  const s = scenario(),
    party = 'customer',
    buyer = s.db.customers[1].id
  const id = s.op('Register company', { party, name: 'Buyer Ltd' })
  s.op('Add buyer', { id, buyer })
  const result = transact(
    s.db,
    { id: buyer, role: 'Customer' },
    { type: 'operation', op: 'Request purchase', sku: s.db.products[0].id, qty: 1 },
  )
  const data = { type: 'operation', op: 'Company decision', id: result.ref, approve: true }
  assert.throws(() => transact(result.db, { id: buyer, role: 'Customer' }, data), /owner/)
  const final = transact(result.db, { id: party, role: 'Customer' }, data)
  assert.equal(final.db.deals[0].status, 'Accepted')
  assert.equal(final.db.deals[0].party, buyer)
})
test('Restock triggers customer alert. Referral points post once and reverse on full return', () => {
  const s = scenario(),
    p = s.db.products.find((p) => p.price && !stock(p))
  s.op('Backorder', { sku: p.id, qty: 1 }, 'customer')
  const buyer = s.post({ type: 'customer', name: 'Buyer', phone: '12345678' })
  s.op('Use referral', { party: 'customer', buyer })
  s.op('Receive import', {
    qty: 1,
    foreign: 100,
    fx: 300,
    freight: 0,
    duty: 0,
    clearing: 0,
    currency: 'USD',
    code: 'SEA02',
    sku: p.id,
    supplier: s.db.suppliers[0].id,
  })
  assert.ok(reminders(s.db, dateKey()).some((x) => x.type === 'Restocked'))
  assert.throws(
    () => s.post({ type: 'Sale', party: buyer, method: 'Cash', lines: [{ id: p.id, qty: 1 }] }),
    /backorder/,
  )
  s.op('Close backorder', { id: records(s.db, 'backorder')[0].id }, 'customer')
  const id = s.post({ type: 'Sale', party: buyer, method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  const ret = s.post({ type: 'return', id, sku: p.id, qty: 1, reason: 'Changed' })
  assert.equal(s.db.points.filter((x) => x.label === 'Referral bonus').length, 1)
  s.post({ type: 'resolve', id: ret, approve: true })
  assert.equal(records(s.db, 'referral')[0].issued, 0)
})
import {
  atBranch,
  updateBranch,
  planRoute,
  demand,
  supplierStats,
  territory,
  reportRows,
  payEstimate,
} from '../src/commerce/suite/management.js'
test('New branch has independent stock, sales, expenses and versioned storage', () => {
  const s = scenario(),
    name = 'Kandy'
  assert.throws(() => s.op('Add branch', { name, address: name, capital: 10000 }, 'stock'))
  const id = s.op('Add branch', { name, address: name, capital: 10000 }),
    root = s.db,
    branch = atBranch(root, id)
  assert.equal(branch.docs.length, 0)
  assert.equal(stock(branch.products[0]), 0)
  const change = transact(
    branch,
    { id: 'admin', role: 'Manager' },
    {
      type: 'entry',
      category: 'Transport',
      direction: 'Expense',
      note: 'Sample',
      method: 'Cash',
      amount: 500,
    },
  )
  const next = updateBranch(root, branch, change.db)
  assert.equal(next.revision, root.revision + 1)
  assert.equal(next.cash.length, root.cash.length)
  assert.equal(atBranch(next, id).cash[0].amount, -500)
  assert.equal(atBranch(next, 'HQ').branchId, undefined)
})
test('Monthly attendance, OT and commission reconcile with salary, duplicate payout fails', () => {
  const s = scenario(),
    employee = s.op('Add employee', { name: 'Demo', department: 'Sales', salary: 50000, rate: 250 }),
    period = dateKey().slice(0, 7)
  const data = { employee, shift: dateKey(), status: 'Present', hours: 2, commission: 1000 }
  s.op('Attendance', data, 'accounts')
  assert.throws(() => s.op('Attendance', data, 'accounts'))
  assert.equal(payEstimate(s.db, employee, period).net, 51500)
  assert.throws(() => s.op('Pay salary', { employee, period }), /Approve/)
  const slip = s.op(
    'Prepare payslip',
    { employee, period, additions: 0, deductions: 0, note: 'Checked' },
    'accounts',
  )
  s.op('Review payslip', { id: slip, status: 'Approved' })
  s.op('Pay salary', { employee, period, slip })
  assert.equal(s.db.cash[0].amount, -51500)
  assert.throws(() => s.op('Pay salary', { employee, period }))
})
test('Route covers current assigned stops once. Report, territory, supplier and demand data are linked', () => {
  const s = scenario(),
    agent = 'agent',
    ids = planRoute(s.db, agent, 'Colombo')
  assert.ok(ids.length)
  s.op('Save route', { agent, ids, start: 'Colombo' }, 'sales')
  assert.equal(s.db.docs.find((x) => x.id === ids[0]).stop, 1)
  assert.throws(() => s.op('Save route', { agent, ids: [], start: 'Colombo' }))
  const d = received(s.db)[0]
  s.op('Rate delivery', { po: d.id, rating: 4, note: 'Good' }, 'stock')
  assert.equal(supplierStats(s.db).find((x) => x.id === d.party).rating, '4.0/5')
  assert.ok(territory(s.db).length > 1)
  assert.ok(demand(s.db, dateKey()).some((x) => x.forecast > 0 && Number.isFinite(x.reorder)))
  const spec = {
    source: 'Sales',
    columns: ['Customer', 'Amount'],
    name: 'Sales per customer',
    group: 'Customer',
    metric: 'Amount',
    filter: '',
  }
  s.op('Save report', spec, 'accounts')
  assert.deepEqual(records(s.db, 'report')[0].columns, spec.columns)
  assert.equal(reportRows(s.db, 'Inventory').length, s.db.products.length)
})
test('Lead history and support tickets track ownership and resolution', () => {
  const s = scenario(),
    id = s.op(
      'New lead',
      { party: 'customer', source: 'Web', due: dateKey(), note: 'Call', value: 30000 },
      'sales',
    )
  s.op('Update lead', { id, stage: 'Won', note: 'Sale', due: dateKey() }, 'sales')
  assert.equal(records(s.db, 'lead')[0].trail[0].stage, 'New')
  const t = s.op('New ticket', { category: 'Product', note: 'Question', party: 'CUS-102' }, 'customer')
  assert.equal(records(s.db, 'ticket')[0].party, 'customer')
  assert.throws(() =>
    s.op('Update ticket', { id: t, owner: 'Sales', status: 'Resolved', note: 'Done' }, 'customer'),
  )
  s.op('Update ticket', { id: t, owner: 'Sales', status: 'Resolved', note: 'Done' }, 'sales')
  assert.equal(records(s.db, 'ticket')[0].status, 'Resolved')
})
test('Purchases above approval limit are held and enter the procurement flow once', () => {
  const s = scenario()
  s.op('Set limits', { margin: 0, expense: 1000, purchase: 100, terms: 30 })
  const po = s.post(
    { type: 'Purchase', party: s.db.suppliers[0].id, lines: [{ id: s.db.products[0].id, qty: 1 }] },
    'stock',
  )
  const id = s.post({ type: 'order', id: po }, 'stock')
  assert.equal(s.db.docs[0].status, 'Draft')
  s.op('Review request', { id, approve: true })
  assert.equal(s.db.docs[0].status, 'Ordered')
})
test('Manager demo links a real sample invoice to a visual fitment and inspection', () => {
  const s = scenario()
  s.op('Try sample fitment', { party: 'customer' })
  assert.equal(lifetime(s.db, records(s.db, 'unit')[0]).hours, 320)
  assert.equal(records(s.db, 'inspection').length, 1)
  assert.throws(() => s.op('Try sample fitment', { party: 'customer' }))
})
test('Scanning the second serial in a lot issues the intended tyre and applies dealer price', () => {
  const s = scenario(),
    p = s.db.products[0]
  tagged(s, p, 'DEMO-1')
  tagged(s, p, 'DEMO-2')
  s.op('Dealer terms', { party: 'customer', rate: 10, target: 500000 })
  s.op('Open till', { float: 500 })
  const data = {
    party: 'customer',
    lines: [{ id: p.id, qty: 1, scanned: ['DEMO-2'] }],
    payments: { Cash: Math.round(0.9 * p.price) },
  }
  s.op('POS sale', data)
  assert.deepEqual(s.db.docs[0].lines[0].serials, ['DEMO-2'])
  assert.throws(() => s.op('POS sale', data), /unavailable/)
})

function setFloor(s, margin) {
  s.op('Set limits', { margin, expense: 100000, purchase: 0, terms: 30 })
}
test('G03 margin uses FIFO and separates manager requests from the reviewer', () => {
  const s = scenario(),
    p = s.db.products[0]
  setFloor(s, 8)
  s.post({ type: 'product', ...p, cost: 100 })
  const action = {
    type: 'Sale',
    party: 'customer',
    method: 'Cash',
    lines: [{ id: p.id, qty: 1, price: 104000 }],
  }
  const id = s.post(action)
  const review = records(s.db, 'approval')[0]
  assert.equal(review.margin.cost, p.cost)
  assert.equal(review.margin.net, 104000)
  assert.equal(review.reason, 'Margin')
  assert.throws(() => s.post(action), /already awaiting/)
  assert.throws(() => s.op('Review request', { id, approve: true }), /different/)
  assert.throws(() => s.op('Review request', { id, approve: true }, 'sales'))
  s.op('Review request', { id, approve: true }, 'accounts')
  assert.equal(s.db.docs[0].user, 'admin')
  assert.equal(records(s.db, 'approval')[0].reviewedBy, 'accounts')
  assert.equal(records(s.db, 'approval')[0].ref, s.db.docs[0].id)
})
test('G03 dealer and trade-in margin review keeps the original till, buyback and held bill', () => {
  const s = scenario(),
    p = s.db.products[0],
    party = 'customer',
    lines = [{ id: p.id, qty: 1 }]
  setFloor(s, 20)
  s.op('Dealer terms', { party, rate: 10, target: 500000 })
  const buyback = s.op('Issue buyback', { party, serial: 'B001', note: 'Used', value: 5000 })
  const shift = s.op('Open till', { float: 500 }, 'sales')
  const hold = s.op('Hold bill', { party, lines }, 'sales')
  const total = Math.round(p.price * 0.9) - 5000
  const id = s.op('POS sale', { party, lines, hold, buyback, payments: { Cash: total } }, 'sales')
  assert.equal(records(s.db, 'approval')[0].margin.net, total)
  assert.equal(records(s.db, 'hold')[0].status, 'Held')
  assert.equal(records(s.db, 'buyback')[0].status, 'Available')
  assert.equal(expectedCash(s.db, drawer(s.db, 'sales')), 500)
  assert.throws(() => s.op('Review request', { id, approve: true }, 'accounts'))
  s.op('Review request', { id, approve: true })
  assert.equal(s.db.docs[0].shift, shift)
  assert.equal(s.db.cash[0].shift, shift)
  assert.equal(records(s.db, 'hold')[0].status, 'Sold')
  assert.equal(records(s.db, 'buyback')[0].status, 'Used')
  assert.equal(expectedCash(s.db, drawer(s.db, 'sales')), 500 + total)
})
test('G03 checkout awaits review after points, can be withdrawn, and rechecks the floor on approval', () => {
  const s = scenario(),
    p = s.db.products[0],
    before = structuredClone(s.db)
  setFloor(s, 28)
  const action = {
    type: 'checkout',
    lines: [{ id: p.id, qty: 1, price: p.price }],
    redeem: 3000,
    delivery: 'Pickup',
    method: 'Pay on pickup',
    name: 'Nimal',
    phone: '0770001111',
  }
  const id = s.post(action, 'customer')
  assert.equal(records(s.db, 'approval')[0].margin.net, p.price - 3000)
  for (const k of ['points', 'cash', 'docs', 'products', 'moves']) assert.deepEqual(s.db[k], before[k])
  assert.throws(() => s.op('Withdraw checkout', { id }))
  s.op('Withdraw checkout', { id }, 'customer')
  assert.throws(() => s.op('Review request', { id, approve: true }))
  const next = s.post(action, 'customer')
  setFloor(s, 29)
  assert.throws(() => s.op('Review request', { id: next, approve: true }), /changed/)
  assert.equal(records(s.db, 'approval')[0].status, 'Pending')
  assert.deepEqual(s.db.points, before.points)
  s.op('Review request', { id: next, approve: false })
  const final = s.post(action, 'customer')
  s.op('Review request', { id: final, approve: true })
  assert.equal(s.db.docs[0].party, 'customer')
  assert.equal(s.db.docs[0].redeemed, 3000)
  assert.equal(s.db.points.length, before.points.length + 1)
})
test('G03 a quote above the initial floor is checked again when invoiced', () => {
  const s = scenario(),
    p = s.db.products[0]
  const q = s.post({
    type: 'Quote',
    party: 'customer',
    lines: [{ id: p.id, qty: 1, price: p.price }],
    expiry: dateKey(7),
  })
  setFloor(s, 30)
  const id = s.post({ type: 'convert', id: q, method: 'Cash' }, 'sales')
  assert.match(id, /^AUTH-/)
  assert.equal(s.db.docs[0].status, 'Open')
  s.op('Review request', { id, approve: true })
  assert.equal(s.db.docs[1].status, 'Converted')
  assert.equal(s.db.docs[0].source, q)
})

test('G04 scan the correct tyre, including out-of-order partial returns across different lot costs', () => {
  const s = scenario(),
    p = s.db.products[0],
    sku = p.id
  tagged(s, p, 'OLD-A')
  s.post({ type: 'stock', id: sku, qty: 1, cost: 50000, code: 'NEW', place: 'shop', note: 'Supplier' })
  const batch = s.db.batches.at(-1).id
  s.op('Register serial', { batch, serial: 'NEW-B', dot: '1225', warranty: 365 })
  const invoice = s.post({
    type: 'Sale',
    party: 'customer',
    method: 'Cash',
    lines: [{ id: sku, qty: p.shop + 1 }],
  })
  const request = () => s.post({ type: 'return', id: invoice, sku, qty: 1, reason: 'Wrong size' })
  const id = request(),
    action = { type: 'resolve', id, approve: true, restock: true }
  const before = structuredClone(s.db)
  assert.throws(() => s.post(action), /serial/)
  assert.throws(() => s.post({ ...action, serials: ['NEW-B', 'NEW-B'] }), /once/)
  assert.throws(() => s.post({ ...action, serials: ['WRONG'] }), /eligible/)
  assert.deepEqual(s.db, before)
  s.post({ ...action, serials: ['new-b'] })
  assert.equal(s.db.returns[0].returnCost, 50000)
  assert.equal(s.db.batches.at(-1).shop, 1)
  assert.equal(contribution(s.db, 'Batch').find((r) => r.name === batch).cost, 0)
  assert.equal(records(s.db, 'unit').find((t) => t.serial === 'OLD-A').status, 'Issued')
  assert.equal(records(s.db, 'unit').find((t) => t.serial === 'NEW-B').status, 'In stock')
  const next = request()
  assert.throws(() => s.post({ ...action, id: next, serials: ['NEW-B'] }), /eligible/)
  s.post({ ...action, id: next, untagged: 1 })
  assert.equal(s.db.returns[0].returnCost, p.cost)
  assert.equal(records(s.db, 'unit').find((t) => t.serial === 'OLD-A').status, 'Issued')
  s.post({ ...action, id: request(), serials: ['OLD-A'] })
  assert.equal(s.db.returns[0].returnCost, p.cost)
  assert.equal(s.db.batches.at(-1).shop, 1)
  assert.throws(
    () => s.op('Register serial', { invoice, batch, serial: 'THIRD', dot: '1225', warranty: 365 }),
    /No free/,
  )
})
test('G04 reject a fitted serial and a serial with a pending warranty claim without releasing either', () => {
  const s = scenario(),
    p = s.db.products[0],
    party = 'customer'
  const first = tagged(s, p, 'FITTED'),
    second = tagged(s, p, 'CLAIM')
  const doc = s.post({ type: 'Sale', party, method: 'Cash', lines: [{ id: p.id, qty: 2 }] })
  const vehicle = s.op('Add vehicle', {
    party,
    name: 'Truck',
    model: 'Truck',
    size: p.size,
    axles: 2,
    meter: 0,
    measure: 'km',
  })
  s.op('Fit tyre', { vehicle, unit: first, position: '1L' })
  s.op('Open claim', { unit: second, note: 'Cracked' })
  const id = s.post({ type: 'return', id: doc, sku: p.id, qty: 1, reason: 'Wrong size' })
  const act = { type: 'resolve', id, approve: true, restock: true }
  assert.throws(() => s.post(act), /exact serial/)
  assert.throws(() => s.post({ ...act, serials: ['FITTED'] }), /fitted/)
  assert.throws(() => s.post({ ...act, serials: ['CLAIM'] }), /warranty/)
  assert.equal(s.db.returns[0].status, 'Pending')
  assert.ok(records(s.db, 'unit').every((u) => u.status === 'Issued'))
})

import { profit } from '../src/commerce/profit.js'
function quarantined() {
  const s = scenario()
  issued(s)
  const doc = s.db.docs[0],
    p = s.db.products[0]
  const id = s.post({ type: 'return', id: doc.id, sku: p.id, qty: 1, reason: 'Check sidewall' })
  s.post({ type: 'resolve', id, approve: true, serials: ['TYRE-1'], restock: false }, 'sales')
  return { s, id, p }
}
test('G05 quarantine keeps units unsellable, releases once and never backdates cost into a closed period', () => {
  const { s, id, p } = quarantined()
  const today = dateKey(),
    next = dateKey(1)
  const before = profit(s.db, today, today)
  const cash = s.db.cash.length
  const inspect = { id, outcome: 'Released', place: 'depot', note: 'Inspected, no damage' }
  assert.equal(records(s.db, 'unit')[0].status, 'Quarantined')
  assert.equal(storeData(s.db, 'customer', today).products[0].shop, stock(p))
  assert.throws(
    () =>
      s.post({ type: 'Sale', method: 'Cash', party: 'customer', lines: [{ id: p.id, qty: stock(p) + 1 }] }),
    /available/,
  )
  assert.throws(() => s.op('Inspect return', inspect, 'sales'), /role/)
  assert.throws(() => s.op('Inspect return', { ...inspect, note: '  ' }, 'stock'), /required/)
  assert.throws(() => s.op('Inspect return', { ...inspect, place: 'invalid' }, 'stock'))
  s.post({ type: 'period', through: today }, 'admin', next)
  assert.throws(() => s.op('Inspect return', inspect, 'stock'), /closed/)
  s.op('Inspect return', inspect, 'stock', next)
  assert.equal(s.db.products[0].depot, p.depot + 1)
  assert.equal(storeData(s.db, 'customer', next).products[0].shop, stock(p) + 1)
  assert.equal(s.db.returns[0].inspection.reviewedBy, 'stock')
  assert.equal(s.db.cash.length, cash)
  assert.equal(records(s.db, 'unit')[0].status, 'In stock')
  assert.equal(ledger(s.db, next, next).find((x) => x.ref === id && x.debit === 'Inventory').amount, p.cost)
  assert.equal(profit(s.db, next, next).gross, p.cost)
  assert.deepEqual(profit(s.db, today, today), before)
  assert.throws(() => s.op('Inspect return', inspect, 'stock', next), /quarantine/)
})
test('G05 supplier dispatch and scrap preserve hold history without a duplicate deduction or supplier credit', () => {
  for (const outcome of ['Supplier dispatch', 'Scrapped']) {
    const { s, id, p } = quarantined()
    const before = ledger(s.db)
    if (outcome === 'Supplier dispatch') {
      assert.throws(() => s.op('Inspect return', { id, outcome, note: 'test' }))
      assert.throws(
        () => s.op('Inspect return', { id, outcome, note: 'test', supplier: s.db.suppliers[0].id }),
        /required/,
      )
    }
    s.op('Inspect return', { id, outcome, note: 'Damage', supplier: s.db.suppliers[0].id, dispatch: 'DN42' })
    assert.equal(s.db.returns[0].inspection.status, outcome)
    assert.equal(records(s.db, 'unit')[0].status, outcome)
    assert.equal(s.db.returns[0].inspection.dispatch, outcome === 'Supplier dispatch' ? 'DN42' : undefined)
    assert.deepEqual(ledger(s.db), before)
    assert.equal(stock(s.db.products[0]), stock(p))
    assert.throws(() => s.op('Inspect return', { id, outcome: 'Released', place: 'shop', note: 'Retry' }))
  }
})

test('G03 approval cannot silently substitute a serial assigned after the original request', () => {
  const s = scenario(),
    p = s.db.products[0]
  setFloor(s, 10)
  const id = s.post(
    { type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 1, price: p.cost }] },
    'sales',
  )
  tagged(s, p, 'JUST-ADDED')
  const before = structuredClone(s.db)
  assert.throws(() => s.op('Review request', { id, approve: true }), /changed/)
  assert.deepEqual(s.db, before)
  s.op('Review request', { id, approve: false })
  assert.equal(records(s.db, 'unit')[0].status, 'In stock')
})
