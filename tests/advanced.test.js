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
function operator(s, login, role, mode) {
  const day = dateKey()
  const employee = s.op('Save employment', {
    code: 'HR-' + login,
    name: login,
    department: 'Sales',
    title: 'Officer',
    site: 'Colombo',
    contract: 'Permanent',
    basis: 'Monthly',
    salary: 75000,
    rate: 500,
    standard: 8,
    roster: 'Day',
    allowance: 0,
    joined: day,
    from: day.slice(0, 7),
    note: 'Initial',
  })
  return s.op('Add employee login', { employee, login, role, mode, state: 'Active', note: 'Create' })
}
function change(s, id, role, mode, state) {
  const user = s.rows('staff').find((x) => x.id === id)
  s.op('Change employee access', {
    id,
    employee: user.employee,
    version: user.accessVersion,
    role,
    mode,
    state,
    note: 'Updated',
  })
}
test('G06-G08 transaction retries, stale revisions, named operator permissions and change history', () => {
  const s = setup(),
    a = { requestId: 'A', expectedRevision: 0 }
  const id = s.sale(a)
  assert.equal(s.sale(a), id)
  assert.throws(() => s.sale({ ...a, requestId: 'B' }), /Stale/)
  assert.equal(s.db.audit.length, 1)
  assert.ok(s.db.audit[0].changes.some((x) => x[0].includes(id)))
  const emp = operator(s, 'nia', 'Sales', 'View only')
  const u = { id: 'staff-nia', role: 'Sales' }
  assert.throws(() => s.post({ type: 'customer', name: 'Demo' }, u), /view-only/)
  change(s, emp, 'Inventory', 'Read and write', 'Active')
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
import { listing, matches, remaining } from '../src/commerce/advanced/trade.js'
test('G21-G23 enforce model and axle match, preserve revisions and accept only current terms', () => {
  const s = setup(),
    sku = s.p.id
  s.op('Map variant', { model: sku, sku, note: 'verified' })
  assert.equal(listing(s.db, s.p, dateKey()).state, 'Available')
  const vehicle = {
    make: 'A',
    model: 'M',
    year: 2022,
    variant: 'D',
    axle: 'Front',
    source: 'manual',
    verified: dateKey(),
    sku,
  }
  s.op('Verify fitment', vehicle)
  assert.equal(matches(s.db, vehicle).length, 1)
  assert.equal(matches(s.db, { ...vehicle, variant: 'E' }).length, 0)
  const old = s.post({ type: 'Quote', lines: s.lines, party: s.party, expiry: dateKey(2) })
  const id = s.op('Issue revision', {
    id: old,
    sku,
    price: s.p.price + 100,
    qty: 2,
    expiry: dateKey(3),
    note: 'quantity',
  })
  const sign = (id) => s.op('Accept quotation', { id, total: s.doc(id).total }, 'customer')
  assert.throws(() => sign(old))
  const convert = () => s.post({ type: 'convert', id, method: 'Cash' })
  assert.throws(convert, /accept/)
  sign(id)
  assert.throws(() => sign(id))
  assert.equal(s.doc(convert()).total, s.doc(id).total)
  assert.throws(convert)
})
test('G24-G25 partial trip, failed handover, retry and final COD settle once', () => {
  const s = setup(),
    sku = s.p.id,
    id = s.post(
      {
        ...s.db.customers[0],
        type: 'checkout',
        lines: [{ id: sku, qty: 6, price: s.p.price }],
        delivery: 'Delivery',
        area: 'Colombo',
        method: 'Pay on delivery',
      },
      'customer',
    )
  const route = (step, data = {}) => s.post({ type: 'route', id, step, note: 'signed', ...data })
  s.op('Set handover', { id, method: 'OTP' })
  const code = s.doc(id).code
  route('Accept')
  route('Prepare')
  route('Dispatch')
  assert.throws(() => route('Part', { qty: 4, sku, code: 'wrong' }), /Incorrect/)
  route('Part', { qty: 4, sku, code })
  assert.equal(remaining(s.doc(id), s.doc(id).lines[0]), 2)
  assert.throws(() => s.post({ type: 'void', id }))
  route('Dispatch')
  const nextCode = s.doc(id).code
  assert.notEqual(nextCode, code)
  assert.throws(() => route('Deliver', { code, collected: s.doc(id).total }), /Incorrect/)
  route('Fail')
  assert.notEqual(s.doc(id).code, nextCode)
  s.op('Plan retry', { id, agent: s.doc(id).agent, day: dateKey(), time: '15:00' })
  route('Dispatch')
  const deliver = () => route('Deliver', { code: s.doc(id).code, collected: s.doc(id).total })
  deliver()
  assert.equal(s.doc(id).code, undefined)
  assert.throws(deliver)
  assert.equal(s.doc(id).trips[1].qty, 2)
  assert.equal(s.db.cash.filter((c) => c.ref === id).length, 1)
})
import { collections, compareStatement, taxReview } from '../src/commerce/advanced/treasury.js'
import { unmatched, supplierLedger } from '../src/commerce/suite/counter.js'
import { statement } from '../src/commerce/statements.js'
import { ledger } from '../src/commerce/books.js'
test('G26-G28 receipts reduce promises, grouped fees post once, allocated advances bridge the two ledgers', () => {
  const s = setup(),
    party = s.party,
    doc = s.sale({ method: 'On account' }),
    other = s.sale({ method: 'On account' })
  s.op('Log promise', { doc, collector: 'Accounts', amount: 30000, due: dateKey(1), note: 'Call' })
  s.post({ type: 'paySale', id: doc, method: 'Cash', amount: 10000 })
  const p = collections(s.db, dateKey(2)).find((x) => x.d.id === doc)
  assert.equal(p.left, 20000)
  assert.equal(p.late, true)
  const receive = (amount, reference) =>
    s.op('Receive deposit', { party, amount, reference, method: 'Bank transfer' })
  const first = receive(9000, 'X'),
    second = receive(6000, 'Y')
  const book = s.db.cash
    .filter((c) => [first, second].includes(c.ref))
    .map((c) => c.id)
    .join(',')
  const bank = s.op('Import statement', { csv: dateKey() + ',B-01,14900' })
  const group = (fee) => s.op('Reconcile group', { bank, book, fee, note: 'fee confirmed' })
  assert.throws(() => group(0))
  group(100)
  assert.throws(() => group(100))
  assert.equal(s.db.cash[0].amount, -100)
  assert.ok(!unmatched(s.db).some((c) => book.split(',').includes(c.id)))
  const id = receive(50000, 'Z'),
    before = s.db.cash.length
  s.op('Apply deposit', { id, doc, amount: 20000 })
  s.op('Apply deposit', { id, doc: other, amount: 15000 })
  assert.throws(() => s.op('Apply deposit', { id, doc, amount: 16000 }))
  assert.equal(s.db.cash.length, before)
  assert.equal(s.rows('deposit')[0].left, 15000)
  assert.equal(statement(s.db, { id: 'admin', role: 'Manager' }, party).unapplied, 30000)
  assert.equal(ledger(s.db).filter((x) => x.note === 'Deposit ' + id).length, 2)
})
test('G29-G30 statement discrepancies, dual approval, overlap protection and prospective tax snapshots', () => {
  const s = setup(),
    supplier = s.db.docs.find((d) => d.type === 'Purchase' && d.status === 'Received').party
  const r = supplierLedger(s.db, supplier)[0]
  const check = compareStatement(s.db, {
    supplier,
    from: r.date,
    to: dateKey(),
    lines: r.id + ',1\n' + r.id + ',2',
  })
  assert.ok(check.checks.some((x) => x.status === 'Duplicate'))
  const data = { tax: 'VAT', from: dateKey(1), to: dateKey(2), rate: 7, note: 'test only' }
  const id = s.op('Propose tax rate', data, 'accounts')
  assert.throws(() => s.op('Approve tax rate', { id }, 'accounts'))
  s.op('Approve tax rate', { id })
  assert.throws(() => s.op('Approve tax rate', { id: s.op('Propose tax rate', data, 'accounts') }), /overlap/)
  const old = s.sale(),
    d = s.post({ type: 'Sale', party: s.party, lines: s.lines, method: 'Cash' }, 'admin', 1)
  assert.equal(s.doc(old).bill.tax, 0)
  assert.equal(s.doc(d).bill.tax, (s.p.price * 0.07) | 0)
  assert.ok(taxReview(s.db, dateKey(1), dateKey(1)).every((x) => x.ok))
})
import { wallet } from '../src/commerce/rewards.js'
import { ticketStage } from '../src/commerce/advanced/engagement.js'
import { calendarRows } from '../src/seasons/calendar.js'
test('G31 only budgeted grants expire, with an advance reminder', () => {
  const s = setup(),
    party = s.party,
    before = wallet(s.db, party).balance
  const id = s.op('Create offer', {
    name: 'December',
    from: dateKey(),
    to: dateKey(10),
    days: 4,
    remind: 2,
    budget: 100,
  })
  s.op('Award points', { id, party, points: 100 })
  assert.throws(() => s.op('Award points', { id, party: s.db.customers[1].id, points: 1 }))
  assert.equal(wallet(s.db, party, dateKey(2)).expiring.length, 1)
  assert.equal(wallet(s.db, party, dateKey(4)).balance, before + 100)
  assert.equal(wallet(s.db, party, dateKey(5)).balance, before)
})
test('G32 retain good lines, require owner, recheck contract and prevent duplicate checkout', () => {
  const s = setup(),
    owner = { id: s.db.customers[1].id, role: 'Customer' },
    sku = s.p.id
  const co = s.op('Register company', { party: owner.id, name: 'Works' })
  s.op('Add buyer', { id: co, buyer: s.party })
  s.op('Set contract', { party: owner.id, sku, price: s.p.price - 500, until: dateKey(3) })
  const lines = sku + ',1'
  const id = s.op('Import bulk order', { lines: lines + '\nmissing,1' }, 'customer')
  assert.equal(s.rows('bulk')[0].lines.length, 2)
  const review = (who) => s.op('Review bulk order', { id, status: 'Approved' }, who)
  assert.throws(() => review(owner))
  s.op('Import bulk order', { id, lines }, 'customer')
  assert.throws(() => review('customer'))
  review(owner)
  const checkout = () =>
    s.post(
      {
        ...s.db.customers[0],
        type: 'checkout',
        delivery: 'Pickup',
        method: 'Pay on pickup',
        lines: s.rows('bulk')[0].lines,
        bulk: id,
      },
      'customer',
    )
  assert.equal(s.doc(checkout()).lines[0].price, s.p.price - 500)
  assert.throws(checkout)
})
test('G33-G34 consent, failed retry deduplication, escalation and reopening', () => {
  const s = setup(),
    party = s.party
  s.op(
    'Save communication preferences',
    { language: 'සිංහල', channel: 'SMS', Marketing: 'No', Service: 'Yes', Orders: 'Yes' },
    'customer',
  )
  const send = (topic) => s.op('Queue message', { topic, party, reference: 'one', note: 'demo' })
  assert.throws(() => send('Marketing'))
  const id = send('Orders')
  const result = (status) => s.op('Simulate delivery', { id, status })
  result('Failed')
  result('Delivered')
  assert.throws(() => result('Delivered'))
  assert.throws(() => send('Orders'))
  const t = s.op('New ticket', { note: 'Original', category: 'Delivery' }, 'customer')
  s.op('Set deadlines', {
    id: t,
    ref: s.sale(),
    replyBy: dateKey(),
    resolveBy: dateKey(3),
    priority: 'High',
    supervisor: 'Lee',
  })
  assert.equal(ticketStage(s.rows('ticket')[0], dateKey(1)), 'Reply overdue')
  s.op('Escalate ticket', { id: t, note: 'Missed reply' }, 'admin', 1)
  for (const status of ['Resolved', 'Reopened'])
    s.op('Update ticket', { id: t, owner: 'Lee', status, note: 'Checked' }, 'admin', 1)
  assert.equal(s.rows('ticket')[0].note, 'Original')
  assert.equal(s.rows('ticket')[0].trail.length, 3)
})
test('G35 Christmas draft is isolated until approved publication and rolls back exactly once', () => {
  const s = setup(),
    current = () => calendarRows(s.db.seasonCalendar).find((x) => x.id === 'christmas').design
  const id = s.op('Save design draft', { event: 'christmas', design: 'tree' }, 'sales')
  assert.equal(current(), 'classic')
  assert.throws(() => s.op('Publish design', { id }))
  s.op('Approve design', { id })
  s.op('Publish design', { id })
  assert.equal(current(), 'tree')
  s.op('Roll back design', { id })
  assert.equal(current(), 'classic')
  assert.throws(() => s.op('Roll back design', { id }))
})
import { consolidated, scenario } from '../src/commerce/advanced/planning.js'
import { reportRows } from '../src/commerce/suite/management.js'
import { queued, conflict } from '../src/commerce/advanced/offline.js'
test('G36-G38 capital at close, revoked report recipient and reorder timing', () => {
  const s = setup(),
    day = dateKey()
  s.op('Add branch', { name: 'North', address: 'North depot', capital: 100000 })
  s.op('Record invested capital', { from: day, amount: 75000, note: 'Opening' })
  s.op('Record invested capital', { from: dateKey(1), amount: 120000, note: 'New' })
  const result = consolidated(s.db, dateKey(-30), day)
  assert.equal(result.capital, 175000)
  assert.equal(result.roi, (100 * result.net) / 175000)
  const recipient = operator(s, 'ops', 'Accounts', 'View only')
  const data = { recipient, source: 'Purchases', due: day, time: '00:00', frequency: 'Weekly' }
  s.op('Schedule report', data)
  s.op('Run due reports')
  assert.equal(s.rows('reportRun')[0].status, 'Ready')
  change(s, recipient, 'Accounts', 'View only', 'Disabled')
  s.op('Run due reports', {}, 'admin', 7)
  assert.deepEqual(s.rows('reportRun')[0].data, [])
  assert.match(s.rows('reportRun')[0].status, /Blocked/)
  for (const name of ['Purchases', 'Returns', 'Agent earnings', 'Workshop jobs'])
    assert.ok(Array.isArray(reportRows(s.db, name)))
  const plan = (lead) =>
    scenario(
      s.db,
      { supplier: s.db.suppliers[0].id, sku: s.p.id, lead, minimum: 50, units: 30, buffer: 2, variance: 0 },
      day,
    )
  assert.ok(plan(30).due < plan(7).due)
  assert.ok(plan(30).qty >= 50)
})
test('G39 an independently approved 80k payslip less 5k posts 75k once', () => {
  const s = setup(),
    employee = s.op('Add employee', { name: 'Ana', department: 'Shop', salary: 80000, rate: 500 }),
    period = dateKey().slice(0, 7)
  const slip = s.op(
    'Prepare payslip',
    { employee, period, additions: 0, deductions: 5000, note: 'Adjustment' },
    'accounts',
  )
  const pay = () => s.op('Pay salary', { employee, period, slip })
  assert.throws(pay)
  s.op('Review payslip', { id: slip, status: 'Approved' })
  pay()
  assert.equal(s.db.cash[0].amount, -75000)
  assert.equal(s.rows('slip')[0].net, 75000)
  assert.throws(pay)
})
test('G40 offline queue rejects reassignment or changed stop, retry cannot credit COD twice', () => {
  const s = setup(),
    id = s.db.docs.find((d) => d.delivery === 'Delivery' && d.status === 'Placed').id
  const agent = { id: s.doc(id).agent, role: 'Agent' }
  for (const step of ['Accept', 'Prepare', 'Dispatch']) s.post({ type: 'route', step, id }, agent)
  const a = queued(s.db, agent, s.doc(id), { note: 'Signed', collected: s.doc(id).total }, 'handover-1')
  const other = structuredClone(s.db)
  other.docs.find((d) => d.id === id).agent = 'different'
  assert.match(conflict(other, agent, a), /Assignment/)
  assert.throws(() => transact(other, agent, a))
  assert.throws(() => s.post({ ...a, version: 0 }, agent), /Route/)
  s.post(a, agent)
  s.post(a, agent)
  assert.equal(s.db.cash.filter((c) => c.ref === id).length, 1)
  assert.equal(conflict(s.db, agent, a), 'Already synced')
})

test('A recall takes priority over an existing reservation without releasing it or allowing new holds', () => {
  const s = setup(),
    batch = 'OPEN-' + s.p.id,
    day = dateKey()
  const quote = () => s.post({ type: 'Quote', lines: s.lines, party: s.party, expiry: dateKey(7) })
  const id = quote()
  s.op('Reserve stock', { id, until: dateKey(3) })
  const rc = s.op('Recall batch', { batch, note: 'supplier notice' })
  assert.equal(s.doc(id).reservedUntil, dateKey(3))
  assert.equal(storeData(s.db, s.party, day).products[0].shop, 0)
  const next = quote()
  assert.throws(() => s.op('Reserve stock', { id: next, until: dateKey(2) }), /reserved/)
  assert.throws(() => s.post({ type: 'convert', id, method: 'Cash' }), /recall/)
  s.op('Close recall', { id: rc, note: 'Inspected' })
  assert.equal(storeData(s.db, s.party, day).products[0].shop, stock(s.p) - 1)
})
import { storeData } from '../src/commerce/suite/crm.js'
test('Warehouse pick skips a recalled bin and stops a shipment recalled in transit', () => {
  const s = setup(),
    lot = 'OPEN-' + s.p.id
  s.op('Locate lot', { id: lot, bin: 'A' })
  const destination = s.op('Add branch', { name: 'South', address: 'Depot', capital: 0 })
  const id = s.op('Dispatch transfer', { lot, source: 'HQ', destination, qty: 1 })
  s.post({ type: 'stock', id: s.p.id, place: 'depot', qty: 2, cost: s.p.cost, code: 'NEXT', note: 'new' })
  const next = s.db.batches.at(-1).id
  s.op('Locate lot', { id: next, bin: 'B' })
  s.op('Recall batch', { batch: lot, note: 'Stop pick' })
  assert.throws(() => s.op('Verify pick', { id: lot, bin: 'A' }), /FIFO/)
  s.op('Verify pick', { id: next, bin: 'B' })
  assert.throws(() => s.op('Receive transfer', { id, qty: 1 }), /recall/i)
  assert.equal(s.db.branches[0].products[0].depot, 0)
})
test('A revoked employee request cannot post via approval, but a reviewer may reject it', () => {
  const s = setup()
  const employee = operator(s, 'clerk', 'Sales', 'Read and write')
  s.op('Set limits', { margin: 10, expense: 100000, purchase: 0, terms: 30 })
  const id = s.post(
    { type: 'Sale', party: s.party, method: 'Cash', lines: [{ id: s.p.id, qty: 1, price: s.p.cost }] },
    { id: 'staff-clerk', role: 'Sales' },
  )
  assert.equal(s.rows('approval')[0].id, id)
  change(s, employee, 'Sales', 'Read and write', 'Disabled')
  const before = s.db.docs.length
  assert.throws(() => s.op('Review request', { id, approve: true }), /access changed/)
  assert.equal(s.rows('approval')[0].status, 'Pending')
  s.op('Review request', { id, approve: false })
  assert.equal(s.db.docs.length, before)
})
test('A discounted revision keeps the previous quote open until independent review', () => {
  const s = setup()
  const q = s.post({ type: 'Quote', party: s.party, lines: s.lines, expiry: dateKey(7) })
  s.op('Set limits', { margin: 10, expense: 100000, purchase: 0, terms: 30 })
  assert.throws(
    () =>
      s.op(
        'Issue revision',
        { id: q, sku: s.p.id, price: s.p.cost, qty: 1, expiry: dateKey(4), note: 'request' },
        'customer',
      ),
    /role/,
  )
  assert.equal(s.rows('approval').length, 0)
  const id = s.op(
    'Issue revision',
    { id: q, sku: s.p.id, price: s.p.cost, qty: 1, note: 'reprice', expiry: dateKey(4) },
    'sales',
  )
  assert.match(id, /^AUTH-/)
  assert.equal(s.doc(q).status, 'Open')
  s.op('Review request', { id, approve: true })
  assert.equal(s.doc(q).status, 'Superseded')
  assert.equal(s.doc(s.doc(q).nextVersion).lines[0].price, s.p.cost)
})
test('Final settlement by advance belongs to the payment day without a second receipt', () => {
  const s = setup(),
    doc = s.sale({ method: 'On account' }),
    amount = s.doc(doc).total,
    party = s.party
  const id = s.op('Receive deposit', { amount, party, reference: 'ADV002', method: 'Cash' })
  const count = s.db.cash.length
  s.op('Apply deposit', { id, doc, amount: amount - 1 }, 'accounts', 1)
  assert.equal(s.doc(doc).settled, undefined)
  s.op('Apply deposit', { id, doc, amount: 1 }, 'accounts', 2)
  assert.equal(s.doc(doc).settled, dateKey(2))
  assert.equal(s.db.cash.length, count)
})
