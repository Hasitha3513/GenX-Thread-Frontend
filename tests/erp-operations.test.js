import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile, dateKey, stock } from '../src/commerce/domain.js'
import { ledger } from '../src/commerce/books.js'
import { profit } from '../src/commerce/profit.js'
import { taxRegister } from '../src/commerce/billing.js'

const today = dateKey()
function setup(withBilling = false) {
  let db = seed()
  const post = (a, id = 'admin', day = today) => {
    const result = transact(
      db,
      {
        id,
        role: profile[id].role,
        ...(withBilling ? { subscriber: id === 'admin' ? 'owner' : 'payer' } : {}),
      },
      a,
      day,
    )
    db = result.db
    const transition = db.ops.find((row) => row.id === result.ref && row.kind === 'control')
    if (transition && a.op?.startsWith('Review · ')) {
      assert.equal(transition.status, a.decision)
      assert.notEqual(transition.reviewer, transition.user)
      assert.ok(Object.keys(transition.result).length > 0)
    }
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
    const original = s.db
    assert.throws(() => review(ref, user || 'accounts'), /Independent|respondent|restricted/i)
    assert.equal(s.db, original)
    review(ref, reviewer)
    assert.throws(() => review(ref, reviewer), /changed|available/i)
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
  review(id, 'admin', 'Declined')
  const recount = approve('M23.06', { batch: b.id, observed: b.depot - 1, counter: 'RECOUNT' }, 'stock')
  assert.equal(s.row(recount).result.Variance, 0)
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
  approve('M33.07', { client, version: 2, consumers: 3, passed: 3, rollback: 'revision 1' })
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

test('tenant handoff evidence and payer-only support, configuration rollback and disputes stay out of trading', () => {
  const s = setup(true),
    { approve, submit, close } = controls(s)
  const settings = structuredClone(s.db.settings),
    cash = structuredClone(s.db.cash)
  approve('M01.01', { company: 'HMTP', owner: 'sample', handoff: 'R1' })
  approve('M01.03', { ticket: 'S1', scope: 'Diagnostics', ...windowDates })
  assert.throws(
    () => submit('M01.03', { ticket: 'S2', scope: 'Diagnostics', start: today, end: dateKey(8) }),
    /seven days/,
  )
  approve('M01.04', { end: today, export: 'Copy', retention: 'Legal hold' })
  const version = approve('M01.05', { business: 'Test company', address: 'Test address', phone: '000-0000' })
  assert.equal(s.db.settings.name, 'Test company')
  close(version, 'accounts')
  assert.deepEqual(s.db.settings, settings)
  const sample = { period: today.slice(0, 7), event: 'ROSTER', sample: today }
  approve('M07.02', sample)
  assert.throws(() => submit('M07.02', sample), /Already/)
  const followup = approve('M07.04', { invoice: 'Demo', due: today, grace: 3, balance: 1000 })
  approve('M07.05', { followup, disputed: 600, caseRef: 'A' })
  assert.throws(() => submit('M07.05', { followup, disputed: 401, caseRef: 'B' }), /exceed/)
  assert.deepEqual(s.db.cash, cash)
})
test('live account and approval sources prevent impersonation, excess approval scope and stale escalation', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  s.db.ops.push({
    id: 'QA-USR',
    kind: 'staff',
    accessVersion: 1,
    active: true,
    login: 'staff-book',
    role: 'Accounts',
    branch: 'HQ',
  })
  const staff = 'QA-USR'
  assert.throws(
    () => submit('M02.01', { staff, login: 'staff-book.OTHER', factor: 'Authenticator', receipt: 'A' }, 'hr'),
    /mismatch/,
  )
  approve('M02.01', { staff, login: 'staff-book.HMTP', factor: 'Authenticator', receipt: 'A' }, 'hr')
  approve('M02.05', { staff, device: 'demo', incident: 'DEVICE' }, 'hr')
  assert.equal(s.row(staff).accessVersion, 2)
  approve('M02.04', { staff, target: 'Accounts', duty: 'None' }, 'hr')
  approve('M04.03', { staff, kind: 'Purchase', ceiling: 1000, ...windowDates })
  s.db.ops.push({
    id: 'AUTH-QA',
    kind: 'approval',
    status: 'Pending',
    user: 'stock',
    action: { type: 'order' },
  })
  approve('M04.05', { approval: 'AUTH-QA', due: today, owner: 'Accounts' })
  const grievance = approve(
    'M14.11',
    { respondent: 'qa-other', category: 'Grievance', file: 'PROTECTED-REFERENCE', ...windowDates },
    'hr',
  )
  assert.equal(s.row(grievance).status, 'Approved')
  assert.doesNotMatch(JSON.stringify(s.db.audit), /PROTECTED-REFERENCE/)
})
test('evidence lifecycle, budget, impairment, withholding, schedule, backup drill and report validation', () => {
  const s = setup(),
    { approve, submit } = controls(s),
    period = today.slice(0, 7)
  const sale = s.post({
    type: 'Sale',
    party: 'customer',
    method: 'On account',
    lines: [{ id: s.db.products[0].id, qty: 1 }],
  })
  const amount = s.doc(sale).total
  approve('M03.01', { registration: 'TEST', currency: 'LKR', legal: 'Test' })
  approve('M05.05', { document: sale, inbound: 'CAPTURE', classification: 'Sale', total: amount })
  const revision = approve('M05.01', { document: sale, file: 'QA-v1', scan: 'Cleared' })
  const sign = approve('M05.03', { revision, signer: 'QA', receipt: 'QA-A' })
  approve('M05.01', { document: sale, file: 'QA-v2', scan: 'Cleared' })
  assert.equal(s.row(sign).status, 'Closed')
  approve('M08.07', { company: 'QA2', period, due: 45, owed: 45, other: 'J-1' })
  approve('M08.10', { sale, mode: 'Provide', value: 1000 })
  assert.throws(() => submit('M08.10', { sale, mode: 'Release', value: 1001 }), /Allowance/)
  approve('M08.10', { sale, mode: 'Release', value: 500 })
  const pay = s.db.cash.find((x) => x.category === 'Procurement')
  approve('M09.04', {
    transfer: pay.id,
    gross: -2 * pay.amount,
    rate: 5000,
    certificate: 'C',
    remittance: 'R',
  })
  const lease = approve('M12.04', {
    asset: 'A1',
    period,
    principal: 4000,
    rate: 100,
    instalment: 1100,
    months: 4,
  })
  assert.equal(s.row(lease).result['Closing balance'], 0)
  s.op('Save snapshot')
  s.op('Test restore', { index: 0 })
  approve('M31.07', { target: 60, actual: 35, evidence: 'DR1' })
  approve('M31.06', { start: today, end: today, purpose: 'Monthly review', custodian: 'QA' })
  approve('M32.03', { start: today, end: today, owner: 'Finance' })
  s.db.ops.push({ id: 'BANK-QA', kind: 'bank', status: 'Matched' })
  approve('M33.04', { stream: 'Bank', source: 'BANK-QA', cursor: 0, next: 10 })
})
test('contribution and year-end reconciliation, benefit splits and approved gratuity eligibility', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  const period = today.slice(0, 7),
    employee = 'EMP-QA'
  s.db.ops.push(
    { id: employee, kind: 'employee', name: 'Sample worker' },
    {
      id: 'PAY-QA',
      kind: 'payroll',
      employee,
      period,
      gross: 50000,
      staffEPF: 3000,
      employerEPF: 4000,
      employerETF: 1000,
      net: 45000,
      apit: 2000,
    },
    { kind: 'remittance', id: 'REM-QA', amount: 7000, period },
    { kind: 'employee', id: 'OLD-QA', exit: today },
  )
  approve('M14.12', { employee, position: 'Foreman', readiness: 'Ready', ...windowDates }, 'hr')
  const election = approve(
    'M14.14',
    { employee, plan: 'Cover', count: 2, fee: 500, share: 1000, ...windowDates },
    'hr',
  )
  assert.equal(s.row(election).result['Monthly deduction'], 150)
  const tax = approve('M16.04', { employee, period, exempt: 10000, fixed: 0, rate: 500, rule: 'demo' }, 'hr')
  assert.equal(s.row(tax).result['Review difference'], 0)
  const fund = { employee, period, staff: 3000, employer: 4000, etf: 1000 }
  assert.throws(() => submit('M16.05', { ...fund, staff: 2000 }, 'hr'), /differ/)
  approve('M16.05', fund, 'hr')
  approve(
    'M16.08',
    {
      employee: 'OLD-QA',
      eligible: 'Eligible',
      years: 3,
      unit: 1500,
      final: 3000,
      recovery: 0,
      authority: 'HR-QA',
    },
    'hr',
  )
  approve('M16.09', { remittance: 'REM-QA', paid: 7000, receipt: 'R1' })
  approve('M16.10', { employee, year: period.slice(0, 4), declared: 50000 })
})
test('service job recovery, fuel log, shutdown collision, replenishment and pick wave limits', () => {
  const s = setup(),
    { approve, submit } = controls(s)
  s.db.ops.push(
    { kind: 'vehicle', id: 'VEH-QA', meter: 0 },
    { kind: 'part', id: 'PART-QA', qty: 2 },
    { kind: 'job', id: 'JOB-QA', costing: { part: 'PART-QA', qty: 2, parts: 400, total: 800 } },
  )
  const vehicle = 'VEH-QA'
  approve('M24.06', { vehicle, meter: 10, litres: 1, value: 50 }, 'stock')
  assert.throws(() => submit('M24.06', { vehicle, meter: 10, litres: 1, value: 50 }, 'stock'), /advance/)
  approve('M25.05', { vehicle, bay: 'A', scope: 'Inspect', ...windowDates }, 'stock')
  assert.throws(() => submit('M25.05', { vehicle, bay: 'B', scope: 'Check', ...windowDates }, 'stock'))
  const part = approve('M29.04', { job: 'JOB-QA', unused: 1, covered: 250 }, 'stock')
  assert.equal(s.row(part).result['Customer charge'], 350)
  assert.equal(s.row('PART-QA').qty, 3)
  const product = s.db.products[0]
  s.post({ type: 'stock', id: product.id, qty: 4, direction: 'Add', place: 'depot', note: 'Batch' })
  const batch = s.db.batches.at(-1).id
  const target = s.op(
    'Propose warehouse bin',
    { code: 'BIN-R', zone: 'A', capacity: 8, purpose: 'Storage', note: 'Bin' },
    'stock',
  )
  s.op('Review warehouse bin', { id: target, decision: 'Approved', note: 'Approved' })
  approve('M23.03', { batch, target, count: 4 }, 'stock')
  const wave = { batch, qty: 3, end: today, picker: 'S1' }
  approve('M23.04', wave, 'stock')
  assert.throws(() => submit('M23.04', wave, 'stock'), /stock/)
})
test('consent, order, supplier and design flows match actual source documents', () => {
  const s = setup(),
    { approve, submit } = controls(s),
    product = s.db.products[0].id,
    customer = 'customer'
  const sale = s.post({
    type: 'Sale',
    method: 'Card demo',
    party: customer,
    lines: [{ id: product, qty: 1 }],
  })
  const amount = s.doc(sale).total
  const receipt = s.db.cash.find((x) => x.ref === sale).id
  approve('M20.03', { receipt, provider: 'QA-01', fee: 50, net: amount - 50 })
  approve('M20.04', { sale, market: 'QA', external: 'EXT1', total: amount }, 'sales')
  const consent = { channel: 'SMS', language: 'English', Orders: 'Yes', Marketing: 'No', Service: 'Yes' }
  s.op('Save communication preferences', consent, 'customer')
  s.db.ops.push({
    kind: 'outgoing',
    id: 'OUT-QA',
    status: 'Queued',
    attempts: [],
    party: customer,
    topic: 'Service',
    channel: 'SMS',
  })
  approve('M06.03', { outgoing: 'OUT-QA', event: 'MSG-A', outcome: 'Delivered' }, 'sales')
  assert.equal(s.row('OUT-QA').status, 'Delivered')
  const contact = { customer, channel: 'SMS', topic: 'Service', next: today, owner: 'Team' }
  approve('M17.03', contact, 'sales')
  assert.throws(() => submit('M17.03', { ...contact, topic: 'Marketing' }, 'sales'), /consent/)
  approve('M03.09', { product, attribute: 'Load rating', format: 'Number', value: '123' }, 'stock')
  const project = approve('M34.01', { concept: 'Demo', price: 200, cost: 100, fixed: 250, units: 4 }, 'stock')
  approve('M34.02', { product, concept: project, revision: 'QA', ...windowDates }, 'stock')
  const po = s.db.docs.find((x) => x.type === 'Purchase' && x.status === 'Ordered')
  approve('M37.03', { purchase: po.id, supplier: po.party, promised: today, value: po.total }, 'stock')
  approve(
    'M18.09',
    { supplier: po.party, product, customer, qty: 5, price: 400, cost: 300, proof: 'ABC', handover: today },
    'sales',
  )
  approve('M37.01', { customer, delegate: 'QA', ceiling: 100, ...windowDates }, 'sales')
})

import { followUps } from '../src/domain/operations/followUp.ts'
import { definitionFor } from '../src/domain/standards/scenarios.ts'

function worksheet(s, requirement, extra = {}) {
  const def = definitionFor(requirement)
  const maker = { HR: 'hr', Accounts: 'accounts', Inventory: 'stock', Sales: 'sales' }[def.roles[0]]
  const employee = 'TEST-PERSON',
    period = today.slice(0, 7)
  const sale = s.db.docs.find((x) => x.status === 'Placed')
  const po = s.db.docs.find((x) => x.status === 'Received')
  s.db.ops.push(
    { id: employee, kind: 'employee', joined: today },
    { id: 'TERMS-DEMO', kind: 'employment', employee, from: period },
  )
  const sku = s.db.products[0].id
  if (requirement === 'M23.07') sale.lines[0].id = po.lines[0].id
  const links = {
    employee,
    supplier: s.db.suppliers[0].id,
    customer: s.db.customers[0].id,
    product: sku,
    sale: sale.id,
    purchase: po.id,
  }
  const samples = {
    'M03.02': { a: 50, b: 35, c: 15 },
    'M03.06': { hours: 0 },
    'M03.08': { currency: 'USD' },
    'M09.05': { loss: 0 },
    'M13.04': { charges: 3 },
    'M14.01': { approved: 4 },
    'M14.08': { new: 'Workshop' },
    'M15.05': { taken: 0, leave: 'Annual' },
    'M16.03': { period, already: 0, bonus: 500, arrears: 230, recovery: 10 },
    'M18.02': { committed: 3 },
    'M20.05': { gross: 4 },
    'M22.08': { received: 3 },
    'M22.09': { second: s.db.products[1].id },
    'M23.07': { sku: po.lines[0].id },
    'M24.10': { available: 10 },
    'M30.03': { units: po.lines[0].received },
    'M35.03': { target: 15, lead: 2, buffer: 3 },
    'M35.04': { stock: 10 },
    'M39.01': { target: 20 },
    'M39.03': { budget: 15 },
  }
  const inputs = Object.fromEntries(
    def.fields.map((f) => [
      f.key,
      f.source
        ? links[f.source]
        : f.options
          ? f.options[0]
          : f.kind === 'number'
            ? Math.max(1, f.min || 0)
            : f.kind === 'date'
              ? today
              : 'Demo',
    ]),
  )
  const paper = s.op('Create workpaper', { requirement, ...inputs, ...samples[requirement], ...extra }, maker)
  s.op('Submit workpaper', { id: paper, version: 1, note: 'Source checked' }, maker)
  s.op('Review workpaper', { id: paper, version: 2, decision: 'Approved', note: 'Checked inputs' })
  return { maker, fields: { paper, due: today, task: 'Check results', epf: 'Include', etf: 'Exclude' } }
}
for (const flow of followUps)
  test(
    flow.id + ' workpaper action needs independent release, tracked completion and replay protection',
    () => {
      const s = setup(),
        { approve, submit, close } = controls(s)
      const { maker, fields } = worksheet(s, flow.id)
      const pay = () => s.db.ops.filter((x) => x.kind === 'payItem')
      assert.equal(pay().length, 0)
      assert.throws(() => submit(flow.id, { ...fields, due: dateKey(-1) }, maker))
      const ref = approve(flow.id, fields, maker)
      assert.equal(s.row(ref).result.Version, 3)
      if (flow.id === 'M16.03') {
        assert.deepEqual(
          pay()
            .map((x) => x.amount)
            .sort((a, b) => a - b),
          [10, 230, 500],
        )
        assert.equal(pay().filter((x) => x.epf).length, 2)
        assert.equal(
          pay().some((x) => x.etf),
          false,
        )
      }
      if (flow.id === 'M35.03') {
        const rop = s.row(s.row(ref).result['Reorder request'])
        assert.equal(rop.status, 'Pending')
        assert.equal(rop.minimum, 5)
        assert.equal(rop.target, 15)
      }
      assert.throws(() => close(ref, 'admin'))
      close(ref, maker)
      assert.equal(s.row(ref).status, 'Closed')
      assert.throws(() => submit(flow.id, fields, maker), /already/)
    },
  )
test('reviewing a changed paper or releasing overlapping payroll items cannot mutate source records', () => {
  const s = setup(),
    { submit, review } = controls(s)
  const { maker, fields } = worksheet(s, 'M16.03')
  const ref = submit('M16.03', fields, maker)
  assert.throws(() => submit('M16.03', fields, maker), /open request/)
  s.op('Archive workpaper', { id: fields.paper, version: 3, note: 'Evidence filed' }, maker)
  assert.throws(() => review(ref), /Source changed/)
  review(ref, 'admin', 'Declined')
  const second = submit('M16.03', fields, maker)
  s.op(
    'Add pay item',
    {
      employee: 'TEST-PERSON',
      period: today.slice(0, 7),
      component: 'Bonus',
      amount: 50,
      note: 'Already paid',
    },
    'accounts',
  )
  assert.throws(() => review(second), /already/)
  assert.equal(s.db.ops.filter((x) => x.kind === 'payItem').length, 1)
})
test('unmatched statement and overcapacity route cannot be released', () => {
  for (const [id, x] of [
    ['M13.04', { charges: 8 }],
    ['M24.10', { drive: 40 }],
  ]) {
    const s = setup(),
      { maker, fields } = worksheet(s, id, x)
    assert.throws(() => controls(s).submit(id, fields, maker), /unmatched|capacity/)
  }
})
