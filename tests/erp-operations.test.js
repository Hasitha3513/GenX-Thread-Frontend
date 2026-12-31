import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile, dateKey, stock } from '../src/commerce/domain.js'
import { ledger } from '../src/commerce/books.js'
import { profit } from '../src/commerce/profit.js'
import { taxRegister } from '../src/commerce/billing.js'

const today = dateKey()
function setup() {
  let db = seed()
  const post = (a, id = 'admin', day = today) => {
    const result = transact(db, { id, role: profile[id].role }, a, day)
    db = result.db
    return result.ref
  }
  const op = (op, fields = {}, ...args) => post({ type: 'operation', op, ...fields }, ...args)
  const doc = (id) => db.docs.find((d) => d.id === id)
  const row = (id) => db.ops.find((r) => r.id === id)
  const order = (n = 5) =>
    post(
      {
        ...db.customers[0],
        type: 'checkout',
        lines: [{ id: db.products[0].id, qty: n, price: db.products[0].price }],
        delivery: 'Delivery',
        area: 'Colombo',
        method: 'Pay on delivery',
      },
      'customer',
    )
  return {
    get db() {
      return db
    },
    post,
    op,
    doc,
    row,
    order,
  }
}

test('T01b all new POs require independent matching including an attempted legacy override', () => {
  const s = setup(),
    sku = s.db.products[0].id
  for (const matching of [undefined, 'Legacy', 'Strict']) {
    const id = s.post(
      { type: 'Purchase', matching, party: s.db.suppliers[0].id, lines: [{ id: sku, qty: 10, price: 600 }] },
      'stock',
    )
    s.post({ type: 'order', id }, 'stock')
    s.post({ type: 'receive', id, receipt: { [sku]: 10 } }, 'stock')
    assert.equal(s.doc(id).matching, 'Strict')
    assert.throws(() => s.post({ type: 'payPO', id, amount: 3000, method: 'Cash' }, 'accounts'))
    assert.equal(ledger(s.db).filter((l) => l.ref === id && l.credit === 'Trade payables').length, 0)
  }
})

for (const finish of ['Deliver', 'Refuse'])
  test('T02 COD handover posts accepted units on the handover day and reconciles on ' + finish, () => {
    const s = setup(),
      p = s.db.products[0],
      initial = stock(p),
      day2 = dateKey(1)
    s.post({ type: 'taxRule', id: 'VAT', name: 'VAT', rate: 18, base: 100, enabled: true })
    const before = profit(s.db, today, day2)
    const id = s.order(),
      route = (step, data = {}, day = today) =>
        s.post({ type: 'route', id, step, note: 'signed', ...data }, 'admin', day)
    for (const step of ['Accept', 'Prepare', 'Dispatch']) route(step)
    route('Part', { qty: 4, sku: p.id })
    const posted = () => ledger(s.db).filter((x) => x.ref === id)
    assert.equal(posted().find((x) => x.credit === 'Sales').amount, p.price * 4)
    assert.equal(s.doc(id).paid, 0)
    assert.equal(profit(s.db, today, day2).revenue - before.revenue, 4 * p.price)
    assert.equal(taxRegister(s.db).find((r) => r.ref === id).amount, Math.round(4 * p.price * 0.18))
    assert.equal(stock(s.db.products[0]), initial - 5)
    assert.throws(() => route('Part', { qty: 4, sku: p.id }))
    if (finish === 'Deliver') {
      route('Dispatch', {}, day2)
      route('Deliver', { collected: s.doc(id).total }, day2)
    } else s.op('Close refused balance', { id, note: 'returned', serials: '' }, 'admin', day2)
    const d = s.doc(id),
      total = (k) =>
        posted()
          .filter((x) => x.credit === k)
          .reduce((n, x) => n + x.amount, 0)
    assert.equal(stock(s.db.products[0]), initial - d.lines[0].qty)
    assert.equal(total('Sales'), d.total - d.bill.tax)
    assert.equal(total('Inventory'), d.lines[0].issueCost)
    assert.equal(total('Output tax'), d.bill.tax)
    assert.equal(profit(s.db, today, day2).revenue - before.revenue, total('Sales'))
    assert.equal(
      taxRegister(s.db)
        .filter((r) => r.ref === id)
        .reduce((n, x) => n + x.amount, 0),
      d.bill.tax,
    )
  })

import { flows, operationName } from '../src/domain/operations/registry.ts'
import { reader } from '../src/domain/operations/model.ts'
function controls(s) {
  let serial = 0
  const submit = (id, values, user = 'accounts', reference = 'CASE-' + ++serial) =>
    s.op(
      operationName(
        flows.find((f) => f.id === id),
        'Submit',
      ),
      { reference, note: 'Sample record', ...values },
      user,
    )
  const review = (id, user = 'admin', decision = 'Approved') =>
    s.op(
      operationName(
        flows.find((f) => f.id === s.row(id).flow),
        'Review',
      ),
      { id, status: 'Pending', decision, note: 'Audited' },
      user,
    )
  const close = (id, user) =>
    s.op(
      operationName(
        flows.find((f) => f.id === s.row(id).flow),
        'Close',
      ),
      { id, status: 'Approved', note: 'Release verified' },
      user,
    )
  const approve = (id, values, user, reviewer) => {
    const ref = submit(id, values, user)
    review(ref, reviewer)
    return ref
  }
  return { submit, review, approve, close }
}
const windowDates = { start: today, end: dateKey(3) }
test('all operations have a distinct command, independent reviewer and typed fields', () => {
  assert.equal(new Set(flows.map((f) => f.id)).size, flows.length)
  for (const f of flows) {
    assert.ok(f.roles.length)
    assert.equal(new Set(f.fields.map((x) => x.key)).size, f.fields.length)
    assert.ok(!f.fields.some((x) => ['reference', 'id', 'op', 'status', 'note', 'type'].includes(x.key)))
  }
})
test('tax registrations enforce independence, effective periods and linked acknowledgements', () => {
  const s = setup(),
    { submit, review, approve } = controls(s)
  const v = { tax: 'VAT', scope: 'Registered', registration: 'DEMO-V', start: today, end: today }
  assert.throws(() => submit('M09.01', v, 'sales'))
  const id = submit('M09.01', v)
  assert.throws(() => review(id, 'accounts'), /independent/i)
  review(id)
  assert.throws(() => review(id), /changed/)
  assert.throws(() => approve('M09.01', v), /conflicting/)
  assert.throws(
    () => submit('M09.06', { ...v, registration: id, declared: 1, credit: 0, receipt: 'TR' }),
    /differ/,
  )
  const filing = approve('M09.06', { ...v, registration: id, declared: 0, credit: 0, receipt: 'TR' })
  const correction = approve('M09.07', {
    filing,
    increase: 50,
    decrease: 0,
    paid: 40,
    receipt: 'T2',
    reason: 'Adjustment',
  })
  assert.equal(s.row(correction).result['Carried balance'], 10)
  assert.equal(s.row(filing).result['Net LKR'], 0)
})
test('respondent cannot see grievance records or review their own case', () => {
  const s = setup(),
    { submit, review } = controls(s)
  const id = submit(
    'M14.11',
    { respondent: 'admin', category: 'Discipline', file: 'DEMO-R', ...windowDates },
    'hr',
  )
  assert.equal(reader(s.row(id), { id: 'admin' }), false)
  assert.throws(() => review(id), /Restricted/)
  assert.throws(() => review(id, 'sales'))
})
test('a stale count and a manual journal to a restricted account fail atomically', () => {
  const s = setup(),
    { submit, review, approve } = controls(s)
  const b = s.db.batches.find((x) => x.depot)
  const id = submit('M23.06', { batch: b.id, observed: 0, counter: 'CT' }, 'stock')
  s.db.batches.find((x) => x.id === b.id).depot--
  assert.throws(() => review(id), /changed/)
  assert.equal(s.row(id).status, 'Pending')
  approve('M08.01', { account: 'Equipment', parent: 'Assets', mode: 'Control only' })
  assert.throws(
    () =>
      s.post({
        type: 'journal',
        date: today,
        debit: 'Equipment',
        credit: 'Prepayments',
        note: 'QA',
        amount: 1,
      }),
    /Control accounts/,
  )
})
test('dispatch needs a current qualified driver and cannot reuse a vehicle or ignore a safety hold', () => {
  const s = setup(),
    { submit, approve, review, close } = controls(s)
  const delivery = s.order(1),
    agent = s.doc(delivery).agent
  const vehicle = s.op('Add vehicle', {
    name: 'QA-1000',
    model: 'QA',
    size: 'R17',
    axles: 2,
    meter: 12,
    measure: 'km',
    party: 'customer',
  })
  const docs = {
    vehicle,
    category: 'Heavy',
    ...windowDates,
    insurance: dateKey(2),
    revenue: dateKey(3),
    rule: 'Require manifests',
    weight: 800,
    volume: 1200,
  }
  approve('M24.01', docs, 'stock')
  const route = (step) => s.post({ type: 'route', id: delivery, step, note: 'test' })
  route('Accept')
  route('Prepare')
  assert.throws(() => route('Dispatch'), /manifest/)
  const trip = { vehicle, delivery, agent, weight: 350, volume: 850, start: today, end: dateKey(1) }
  assert.throws(() => submit('M24.04', trip, 'stock'), /qualification/)
  approve('M24.02', { ...windowDates, agent, category: 'Heavy', permit: '****1234' }, 'stock')
  assert.throws(() => submit('M24.04', { ...trip, end: dateKey(3) }, 'stock'), /insurance/)
  assert.throws(() => submit('M24.04', { ...trip, weight: 801 }, 'stock'), /exceeds/)
  approve('M24.04', trip, 'stock')
  assert.throws(() => submit('M24.04', { ...trip, delivery: s.order(1) }, 'stock'), /conflicting/)
  const incident = submit(
    'M24.09',
    { vehicle, claim: 'DEMO-CL', loss: 1500, covered: 800, occurred: today },
    'stock',
  )
  assert.throws(() => route('Dispatch'), /safety/)
  review(incident)
  assert.throws(() => close(incident, 'admin'), /second/)
  close(incident, 'stock')
  route('Dispatch')
  assert.equal(s.doc(delivery).route, 'On road')
})

import { availableGifts } from '../src/domain/operations/commerce.ts'
test('gift issue, split POS tender, replay and refund settle the original liability once', () => {
  const s = setup(),
    p = s.db.products[0],
    { approve } = controls(s)
  const card = approve(
    'M19.07',
    { customer: 'customer', value: 2000, end: dateKey(3), payment: 'QA-BANK' },
    'sales',
  )
  s.op('Open till', { float: 0 }, 'sales')
  const sale = {
    party: 'customer',
    gift: card,
    giftAmount: 2000,
    payments: { Cash: p.price - 2000 },
    lines: [{ id: p.id, qty: 1 }],
  }
  assert.throws(() => s.op('POS sale', { ...sale, party: s.db.customers[1].id }, 'sales'))
  const id = s.op('POS sale', sale, 'sales')
  assert.equal(availableGifts(s.db, 'customer', today).length, 0)
  assert.equal(s.db.cash.find((x) => x.ref === id).amount, p.price - 2000)
  assert.throws(() => s.op('POS sale', sale, 'sales'))
  const ret = s.post({ type: 'return', id, sku: p.id, qty: 1, reason: 'Wrong fit' })
  s.post({ type: 'resolve', id: ret, approve: true, restock: true, serials: [] })
  assert.equal(availableGifts(s.db, 'customer', today)[0].balance, 2000)
  assert.equal(s.db.cash.find((x) => x.ref === ret).amount, 2000 - p.price)
  const rows = ledger(s.db)
  assert.equal(rows.filter((x) => x.debit === 'Gift card liability' && x.ref === id)[0].amount, 2000)
  assert.equal(rows.find((x) => x.credit === 'Gift card liability' && x.ref === ret).amount, 2000)
})
test('offline device sequence, pending till close and reviewed card dispute', () => {
  const s = setup(),
    p = s.db.products[0],
    { submit, review, close } = controls(s)
  const till = s.op('Open till', { float: 0 }, 'sales')
  const sale = s.op(
    'POS sale',
    { party: 'customer', payments: { 'Card demo': p.price }, lines: [{ id: p.id, qty: 1 }] },
    'sales',
  )
  const record = { till, sale, device: 'QA-DEV', sequence: 1, value: p.price }
  assert.throws(() => submit('M19.06', { ...record, sequence: 2 }, 'sales'), /sequence/)
  const id = submit('M19.06', record, 'sales')
  assert.throws(() => s.op('Close till', { id: till, counted: 0 }, 'sales'), /pending offline/)
  review(id)
  s.op('Close till', { id: till, counted: 0 }, 'sales')
  const receipt = s.db.cash.find((x) => x.ref === sale).id
  const dispute = submit('M20.06', { receipt, claimed: 300, end: dateKey(2), notice: 'QA-CB' })
  const ret = s.post({ type: 'return', id: sale, sku: p.id, qty: 1, reason: 'Wrong fit' })
  const resolve = () => s.post({ type: 'resolve', id: ret, approve: true, restock: true, serials: [] })
  assert.throws(resolve, /dispute/)
  review(dispute)
  close(dispute, 'accounts')
  resolve()
  assert.equal(s.db.cash.find((c) => c.ref === ret).amount, -p.price)
})

import { staffStatus } from '../src/commerce/hr/permissions.js'
test('staff suspension invalidates existing session, expiry and cross-role denials', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  const employee = s.op(
    'Save employment',
    {
      code: 'HRQA',
      name: 'Test Employee',
      department: 'Operations',
      title: 'Fitter',
      site: 'Yard',
      contract: 'Permanent',
      basis: 'Monthly',
      joined: '2026-10-01',
      from: '2026-10',
      salary: 100000,
      rate: 500,
      standard: 8,
      allowance: 0,
      roster: 'Day',
      note: 'Demo',
    },
    'hr',
  )
  const staff = s.op('Enable self service', { id: employee, login: 'qatest' })
  const version = s.row(staff).accessVersion || 0
  assert.throws(
    () => submit('M02.04', { staff, target: 'Accounts', duty: 'Supplier creation' }, 'hr'),
    /Incompatible/,
  )
  approve('M02.02', { staff, mode: 'Suspend', ...windowDates }, 'hr')
  assert.equal(staffStatus(s.db, s.row(staff), today), 'Suspended')
  assert.equal(s.row(staff).accessVersion, version + 1)
  assert.equal(staffStatus(s.db, s.row(staff), dateKey(4)), 'Active')
  assert.throws(
    () => submit('M07.04', { invoice: 'T', due: today, grace: 1, balance: 1 }, 'accounts'),
    /outside/,
  )
})
test('ceiling applies at order and aliases preserve original invoices', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  approve('M04.01', { kind: 'Purchase', ceiling: 50, ...windowDates })
  const lines = [{ id: s.db.products[0].id, qty: 1, price: 100 }]
  const id = s.post({ type: 'Purchase', party: s.db.suppliers[0].id, lines }, 'stock')
  const auth = s.post({ type: 'order', id }, 'stock')
  assert.equal(s.row(auth).status, 'Pending')
  assert.equal(s.doc(id).status, 'Draft')
  const old = s.db.customers[1].id,
    keep = s.db.customers[2].id
  const sale = () => s.post({ type: 'Sale', party: old, method: 'Cash', lines })
  const previous = sale()
  approve('M03.11', { old, keep, proof: 'QA' })
  assert.throws(sale, /surviving/)
  assert.throws(() => submit('M03.11', { old: keep, keep: old, proof: 'QA-2' }), /circular/)
  assert.equal(s.doc(previous).party, old)
})
test('voided numbers are never reused, obsolete document versions cannot be signed', () => {
  const s = setup(),
    { approve, submit, close } = controls(s),
    document = s.db.docs[0].id
  const number = approve('M03.10', { document, series: 'QA' })
  close(number, 'accounts')
  const next = approve('M03.10', { document, series: 'QA' })
  assert.equal(s.row(next).result.Number, 'QA-000002')
  const revision = approve('M05.01', { document, file: 'REV1', scan: 'Cleared' })
  approve('M05.01', { document, file: 'REV2', scan: 'Quarantined' })
  assert.throws(() => submit('M05.03', { revision, signer: 'A', receipt: 'B' }), /latest/)
})

test('service scopes, atomic queue, replay, retries and revocation', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  const employee = s.op(
    'Save employment',
    {
      code: 'QAST',
      name: 'Sample',
      department: 'Operations',
      title: 'Fitter',
      site: 'Yard',
      contract: 'Permanent',
      basis: 'Monthly',
      joined: '2026-10-01',
      from: '2026-10',
      salary: 100000,
      rate: 500,
      standard: 8,
      allowance: 0,
      roster: 'Day',
      note: 'Demo',
    },
    'hr',
  )
  const identity = approve(
    'M02.06',
    { employee, client: 'QA', scope: 'Orders', keyRef: 'slot1', ...windowDates },
    'hr',
  )
  assert.throws(() => submit('M33.01', { identity, scope: 'Inventory', ...windowDates }), /scope/)
  const client = approve('M33.01', { identity, scope: 'Orders', ...windowDates })
  const sale = {
    type: 'Sale',
    party: 'customer',
    lines: [{ id: s.db.products[0].id, qty: 1 }],
    method: 'Cash',
    requestId: 'evt-demo',
  }
  const invoice = s.post(sale)
  assert.equal(s.post(sale), invoice)
  const rows = () => s.db.ops.filter((x) => x.kind === 'outbound')
  assert.equal(rows().length, 1)
  const outbound = rows()[0].id
  assert.equal(s.row(outbound).ref, invoice)
  approve('M33.06', { outbound, receipt: 'FIRST', outcome: 'Retry' })
  approve('M33.06', { outbound, receipt: 'SECOND', outcome: 'Acknowledged' })
  assert.throws(() => submit('M33.06', { outbound, receipt: 'THIRD', outcome: 'Retry' }))
  const inbound = { client, event: 'E1', document: invoice, proof: 'sample' }
  approve('M33.02', inbound)
  assert.throws(() => submit('M33.02', inbound))
  controls(s).close(client, 'accounts')
  s.post({ ...sale, requestId: 'evt-demo2' })
  assert.equal(rows().length, 1)
})
test('CSV price preview rejects duplicates and stale changes. Approval updates sellable stock without modifying historical documents', () => {
  const s = setup(),
    { submit, approve, review } = controls(s),
    p = s.db.products[0]
  const prices = () => s.db.products[0].price
  const csv = (n) => 'sku,price\n' + p.id + ',' + n
  const original = structuredClone(s.db.docs)
  assert.throws(
    () => submit('M33.03', { source: 'A', csv: csv(p.price) + '\n' + p.id + ',' + p.price }, 'stock'),
    /duplicate/,
  )
  const pending = submit('M33.03', { source: 'P', csv: csv(p.price + 1) }, 'stock')
  assert.equal(prices(), p.price)
  approve('M33.03', { source: 'N', csv: csv(p.price + 2) }, 'stock')
  assert.equal(prices(), p.price + 2)
  assert.throws(() => review(pending), /changed/)
  assert.deepEqual(s.db.docs, original)
  const result = approve('M32.05', { source: 'STOCK', rows: s.db.products.length }, 'stock')
  assert.equal(s.row(result).result['Unreconciled SKUs'], 0)
})

test('purchase conversion is effective, cannot be forged and freezes on order lines', () => {
  const s = setup(),
    { approve, close } = controls(s),
    p = s.db.products[0]
  const unit = approve('M03.05', { ...windowDates, label: 'Pair', factor: 2, product: p.id }, 'stock')
  const order = (qty) =>
    s.post(
      {
        type: 'Purchase',
        party: s.db.suppliers[0].id,
        lines: [{ id: p.id, price: 100, qty, packs: 2, unit }],
      },
      'stock',
    )
  assert.throws(() => order(2), /packs/)
  const id = order(4)
  close(unit, 'stock')
  assert.throws(() => order(4))
  assert.equal(s.doc(id).lines[0].packaging.factor, 2)
  assert.equal(s.doc(id).total, 400)
})
test('approved releases, mileage and operating expense distribution post only once', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  const v = { total: 101, months: 3, period: today.slice(0, 7), schedule: 'ACCRUAL-A' }
  const release = approve('M08.05', v)
  assert.equal(s.row(release).result.Release, 33)
  assert.equal(s.db.journals.find((j) => j.id === 'JV-' + release).amount, 33)
  assert.throws(() => submit('M08.05', v), /Duplicate/)
  const employee = s.op(
    'Save employment',
    {
      code: 'QA-TRAVEL',
      name: 'Employee',
      department: 'Operations',
      title: 'Fitter',
      site: 'Yard',
      contract: 'Permanent',
      basis: 'Monthly',
      joined: '2026-10-01',
      from: '2026-10',
      salary: 100000,
      rate: 500,
      standard: 8,
      allowance: 0,
      roster: 'Day',
      note: 'Demo',
    },
    'hr',
  )
  const request = { employee, travel: today, receipt: 'M-TEST', km: 17, unit: 15, extra: 100 }
  const mileage = approve('M13.02', request, 'hr')
  assert.throws(() => submit('M13.02', request, 'hr'), /already/i)
  const expense = s.db.cash.find((x) => x.ref === mileage)
  assert.equal(expense.amount, -355)
  const split = approve('M08.12', {
    expense: expense.id,
    first: 'Transport',
    second: 'Operations',
    share: 50,
  })
  assert.equal(s.row(split).result.First + s.row(split).result.Second, 355)
})
test('budget transfers conserve the approved pool and block overdrafts', () => {
  const s = setup(),
    { submit, approve } = controls(s)
  const budget = (centre) => {
    const id = s.op(
      'Propose purchase budget',
      { centre, period: dateKey(32).slice(0, 7), ceiling: 500, note: 'QA' },
      'accounts',
    )
    s.op('Review purchase budget', { id, decision: 'Approved', note: 'QA' })
    return id
  }
  const from = budget('Operations'),
    to = budget('Transport')
  approve('M11.03', { from, to, amount: 150 })
  assert.equal(s.row(from).ceiling, 350)
  assert.equal(s.row(to).ceiling, 650)
  assert.throws(() => submit('M11.03', { from, to, amount: 351 }), /budget/)
})
test('bin putaway refuses overloaded handling units before moving any stock', () => {
  const s = setup(),
    { submit, approve } = controls(s),
    product = s.db.products[0]
  const destination = s.op(
    'Propose warehouse bin',
    { code: 'BIN-A', zone: 'A', capacity: 50, purpose: 'Storage', note: 'Test' },
    'stock',
  )
  s.op('Review warehouse bin', { id: destination, decision: 'Approved', note: 'Test' })
  s.post({ type: 'stock', id: product.id, qty: 4, direction: 'Add', place: 'depot', note: 'Stock check' })
  const batch = s.db.batches.at(-1).id
  const request = { batch, destination, unit: 'HU001', kg: 100, capacity: 110, litres: 60, volume: 50 }
  assert.throws(() => submit('M23.02', request, 'stock'), /capacity/)
  approve('M23.02', { ...request, volume: 100 }, 'stock')
  assert.equal(s.db.batches.find((x) => x.id === batch).bin, 'BIN-A')
})
