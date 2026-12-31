import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, openBalance } from '../src/commerce/domain.js'
import { ledger, trial } from '../src/commerce/books.js'
import { records } from '../src/commerce/suite/core.js'
import { supplierLedger } from '../src/commerce/suite/counter.js'
import { payables } from '../src/commerce/suite/finance.js'
import { taxRegister } from '../src/commerce/billing.js'
const day = '2026-12-30'
function setup() {
  let db = seed()
  const roles = { admin: 'Manager', accounts: 'Accounts', stock: 'Inventory', hr: 'HR', sales: 'Sales' }
  const post = (a, id = 'admin', date = day) => {
    const res = transact(db, { id, role: roles[id] }, a, date)
    db = res.db
    return res.ref
  }
  const op = (op, a = {}, id, date) => post({ type: 'operation', op, ...a }, id, date)
  return { get db() { return db }, post, op }
}
test('ERP-Standard T01: strict PO recognizes accepted stock, disputed invoice hold, independent approval and partial payment', () => {
  const s = setup()
  const sku = s.db.products[0].id, party = s.db.suppliers[0].id
  const id = s.post({ type: 'Purchase', party, matching: 'Strict', lines: [{ id: sku, qty: 10, price: 600 }] }, 'stock')
  const doc = () => s.db.docs.find(x => x.id === id)
  s.post({ type: 'order', id }, 'stock')
  s.post({ type: 'receive', id, receipt: { [sku]: 8 } }, 'stock')
  assert.equal(openBalance(doc()), 0)
  let entries = ledger(s.db).filter(x => x.ref === id)
  assert.equal(entries.find(x => x.credit === 'Goods received clearing').amount, 4800)
  assert.equal(entries.filter(x => x.credit === 'Trade payables').length, 0)
  const bill = s.op('Match supplier bill', { line: id + '|' + sku, bill: 'INV-100', qty: 10, price: 600 }, 'accounts')
  assert.throws(() => s.op('Approve supplier invoice', { id: bill, note: 'Checked' }), /unmatched|dispute/i)
  assert.throws(() => s.post({ type: 'payPO', id, amount: 3000, method: 'Cash' }, 'accounts'))
  s.op('Correct supplier bill', { id: bill, price: 600, qty: 8, note: 'Corrected invoice' }, 'accounts')
  assert.throws(() => s.op('Approve supplier invoice', { id: bill, note: 'Checked' }, 'accounts'), /independent/i)
  s.op('Approve supplier invoice', { id: bill, note: 'Checked' })
  assert.equal(openBalance(doc()), 4800)
  assert.equal(doc().status, 'Partial')
  assert.equal(doc().lines[0].qty - doc().lines[0].received, 2)
  assert.throws(() => s.post({ type: 'payPO', id, amount: 3000, method: 'Cash' }, 'accounts'), /approved payment/)
  const payment = s.op('Request supplier payment', { document: id, amount: 3000, reference: 'PAY-1', method: 'Cash', note: 'Partial payment' }, 'accounts')
  assert.throws(() => s.op('Request supplier payment', { document: id, amount: 1801, reference: 'PAY-2', method: 'Cash', note: 'Exceeds reserved balance' }, 'accounts'))
  assert.throws(() => s.op('Review supplier payment', { id: payment, decision: 'Approved', note: 'Self approval' }, 'accounts'), /independent/)
  s.op('Review supplier payment', { id: payment, decision: 'Approved', note: 'Approved independently' })
  assert.throws(() => s.op('Record approved supplier payment', { id: payment, note: 'Wrong operator' }))
  s.op('Record approved supplier payment', { id: payment, note: 'Receipt 100' }, 'accounts')
  assert.equal(records(s.db,'supplierPayment').find(r=>r.id===payment).status,'Posted')
  assert.throws(() => s.op('Record approved supplier payment', { id: payment, note: 'Replay' }, 'accounts'))
  assert.equal(openBalance(doc()), 1800)
  assert.throws(() => s.post({ type: 'payPO', id, amount: 1801, method: 'Cash' }, 'accounts'))
  assert.throws(() => s.op('Approve supplier invoice', { id: bill, note: 'Replay' }))
  assert.equal(supplierLedger(s.db, party).filter(x => x.ref === id).at(-1).amount, -3000)
  assert.equal(payables(s.db, day).find(x => x.id === id).amount, 1800)
  entries = ledger(s.db).filter(x => x.ref === id)
  const t = trial(entries)
  assert.equal(t.find(x => x.name === 'Trade payables').credit, 1800)
  assert.equal(t.find(x => x.name === 'Goods received clearing').credit, 0)
  assert.equal(t.find(x => x.name === 'Inventory').debit, 4800)
})
test('Strict PO apportions original VAT across separately approved bills and rejects reused invoice reference', () => {
  const s = setup(), sku = s.db.products[0].id, party = s.db.suppliers[0].id
  s.post({ type: 'taxRule', id: 'VAT', name: 'VAT', rate: 18, base: 100, enabled: true })
  const id = s.post({ type: 'Purchase', party, matching: 'Strict', lines: [{ id: sku, qty: 3, price: 101 }] }, 'stock')
  s.post({ type: 'order', id }, 'stock')
  s.post({ type: 'receive', id, receipt: { [sku]: 3 } }, 'stock')
  for (const [qty, ref] of [[1, 'V-1'], [2, 'V-2']]) {
    const bill = s.op('Match supplier bill', { line: id + '|' + sku, bill: ref, qty, price: 101 }, 'accounts')
    s.op('Approve supplier invoice', { id: bill, note: 'Approved' })
  }
  const d = s.db.docs.find(x => x.id === id)
  assert.equal(openBalance(d), d.total)
  assert.equal(taxRegister(s.db).filter(x => x.ref === id).reduce((n, x) => n + x.amount, 0), d.bill.tax)
  const id2 = s.post({ type: 'Purchase', party, matching: 'Strict', lines: [{ id: sku, qty: 1, price: 101 }] })
  s.post({ type: 'order', id: id2 })
  s.post({ type: 'receive', id: id2, receipt: { [sku]: 1 } })
  assert.throws(() => s.op('Match supplier bill', { line: id2 + '|' + sku, bill: 'V-1', qty: 1, price: 101 }), /duplicate|already/i)
})
test('New issued invoices keep issuer and party print address after contact or settings edits', () => {
  const s = setup(), customer = s.db.customers[0], p = s.db.products[0]
  const old = structuredClone(s.db.settings)
  const id = s.post({ type: 'Sale', party: customer.id, method: 'Cash', lines: [{ id: p.id, qty: 1 }] })
  const original = s.db.docs.find(x => x.id === id).issuedParties
  assert.equal(original.issuer.address, old.address)
  assert.equal(original.party.address, customer.address)
  s.post({ type: 'settings', ...old, address: 'Changed synthetic address' })
  s.post({ type: 'customer', ...customer, address: 'Different synthetic address' })
  assert.deepEqual(s.db.docs.find(x => x.id === id).issuedParties, original)
})
test('Employment end can revoke access with outstanding asset recovery without silently closing recovery tasks', () => {
  const s = setup()
  const employee = s.op('Save employment', { code: 'ERP-TEST', name: 'Sample', department: 'Operations', title: 'Fitter', site: 'Yard', contract: 'Permanent', basis: 'Monthly', joined: '2026-10-01', from: '2026-10', salary: 100000, rate: 500, standard: 8, allowance: 0, roster: 'Day', note: 'Demo' }, 'hr')
  s.op('Enable self service', { id: employee, login: 'synthetic-exit' })
  const asset = s.op('Open HR task', { employee, record: 'Asset', title: 'Toolbox', owner: 'HR', due: day, note: 'Custody unresolved' })
  assert.throws(() => s.op('Record employment end', { id: employee, exit: day, note: 'End' }, 'hr'))
  s.op('Record employment end', { id: employee, exit: day, note: 'End with recovery open' })
  assert.equal(records(s.db, 'employee').find(x => x.id === employee).exit, day)
  assert.equal(records(s.db, 'staff').find(x => x.employee === employee).active, false)
  assert.equal(records(s.db, 'staffFile').find(x => x.id === asset).closed, undefined)
  assert.throws(() => s.op('Enable self service', { id: employee, login: 'synthetic-reopen' }))
  s.op('Close HR task', { id: asset, note: 'Recovered independently' })
  assert.equal(records(s.db, 'staffFile').find(x => x.id === asset).closed, day)
})

import { canOpen } from '../src/commerce/access.js'
import { moduleEnabled, todayColombo } from '../src/domain/rules/entitlements.js'
import { newBranch } from '../src/commerce/suite/management.js'
test('I09 local module entitlement denies optional direct routes and operations, preserves manual dispatch and other branches', () => {
  const s = setup(), now = todayColombo()
  assert.equal(canOpen('Manager', 'routes', s.db), true)
  assert.throws(() => s.op('Set module entitlement', { module: 'route-planning', from: now, state: 'Disabled', note: 'Policy' }, 'accounts', now))
  s.op('Set module entitlement', { module: 'route-planning', from: now, state: 'Disabled', note: 'Policy' }, 'admin', now)
  assert.equal(canOpen('Manager', 'routes', s.db), false)
  assert.equal(canOpen('Sales', 'routes', s.db), false)
  assert.equal(canOpen('Sales', 'dispatch', s.db), true)
  assert.throws(() => s.op('Save route', { agent: 'agent', ids: [], start: 'Colombo' }, 'sales', now), /disabled/)
  assert.equal(moduleEnabled(newBranch(s.db, 'other', 'Other branch', 'Synthetic address', 0), 'route-planning', now), true)
  s.op('Set module entitlement', { module: 'route-planning', from: now, state: 'Enabled', note: 'Reinstated' }, 'admin', now)
  assert.equal(canOpen('Manager', 'routes', s.db), true)
  assert.equal(records(s.db, 'moduleEntitlement').length, 2)
})
test('Access recertification is assignment-version specific and independent; revocation prevents subsequent sign-in', () => {
  const s = setup()
  const employee = s.op('Save employment', { code: 'ERP-REVIEW', name: 'Synthetic review', department: 'Operations', title: 'Fitter', site: 'Yard', contract: 'Permanent', basis: 'Monthly', joined: '2026-10-01', from: '2026-10', salary: 100000, rate: 500, standard: 8, allowance: 0, roster: 'Day', note: 'Demo' }, 'hr')
  const id = s.op('Add employee login', { employee, login: 'review', role: 'Sales', mode: 'Read and write', state: 'Active', note: 'Create' })
  const review = s.op('Open access review', { account: id, due: day, note: 'Quarterly check' })
  assert.throws(() => s.op('Open access review', { account: id, due: day, note: 'Duplicate' }))
  assert.throws(() => s.op('Decide access review', { id: review, decision: 'Revoke', note: 'Self' }), /Independent/)
  s.op('Change employee access', { id, employee, version: 1, role: 'Sales', mode: 'Read and write', state: 'Active', note: 'Updated' })
  assert.throws(() => s.op('Decide access review', { id: review, decision: 'Revoke', note: 'Old revision' }, 'accounts'), /changed/)
  s.op('Cancel access review', { id: review, note: 'Assignment updated' })
  const next = s.op('Open access review', { account: id, due: day, note: 'New assignment check' })
  s.op('Decide access review', { id: next, decision: 'Revoke', note: 'No longer needed' }, 'accounts')
  assert.equal(records(s.db, 'staff').find(x => x.id === id).active, false)
  assert.throws(() => transact(s.db, { id: 'staff-review', role: 'Sales' }, { type: 'customer', name: 'Synthetic' }, day), /access changed/)
})
test('Legal hold blocks retention eligibility at request and review; different reviewer releases hold and no source record is deleted', () => {
  const s = setup(), sku = s.db.products[0].id
  const doc = s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: sku, qty: 1 }] })
  const id = s.op('Register document control', { document: doc, retainUntil: day, note: 'Synthetic policy' }, 'accounts')
  const pending = s.op('Request document disposal review', { id, note: 'Eligible' }, 'accounts')
  const hold = s.op('Place document hold', { id, case: 'CASE-1', note: 'Investigation' })
  assert.throws(() => s.op('Request document disposal review', { id, note: 'Hold present' }, 'accounts'), /hold/i)
  assert.throws(() => s.op('Decide document disposal review', { id: pending, decision: 'Approve eligibility', note: 'Hold present' }), /hold/i)
  assert.throws(() => s.op('Release document hold', { id: hold, note: 'Self' }), /different reviewer/)
  s.op('Release document hold', { id: hold, note: 'Independent release' }, 'accounts')
  s.op('Decide document disposal review', { id: pending, decision: 'Approve eligibility', note: 'Checked' })
  assert.ok(s.db.docs.find(d => d.id === doc))
  assert.match(records(s.db, 'disposalReview').find(r => r.id === pending).status, /no deletion/)
})

test('Approved purchase requisitions convert only approved quantities and unit prices', () => {
  const s = setup(), sku = s.db.products[0].id, party = s.db.suppliers[0].id
  const req = s.op('Submit purchase requisition',{ sku, qty: 5, estimate: 600, centre:'Operations', due: day, note:'Synthetic restock' },'stock')
  const convert = (qty,price=600) => s.op('Convert purchase requisition',{ id:req, qty, price, party },'stock')
  assert.throws(() => convert(1), /approved/)
  s.op('Review purchase requisition',{id:req,decision:'Approved',note:'Make/check'},'accounts')
  assert.throws(() => convert(1,601))
  convert(2)
  assert.throws(() => convert(4))
  convert(3)
  const r = records(s.db,'requisition').find(x=>x.id===req)
  assert.equal(r.status,'Converted')
  assert.equal(r.converted,5)
  assert.equal(s.db.docs.filter(d=>d.source===req && d.matching==='Strict').length,2)
  assert.throws(() => convert(1))
})
test('Supplier qualification, agreement quantity and budget commitment controls block new orders', () => {
  const s=setup(), sku=s.db.products[0].id, party=s.db.suppliers[0].id
  const draft = (qty,extra={}) => s.post({type:'Purchase',party,lines:[{id:sku,qty,price:600}],...extra},'stock')
  const q=s.op('Propose supplier qualification',{party,from:day,until:'2027-01-31',decision:'Suspended',note:'Review'},'stock')
  s.op('Review supplier qualification',{id:q,decision:'Approved',note:'Check'},'accounts')
  assert.throws(()=>draft(1),/suspended/)
  const q2=s.op('Propose supplier qualification',{party,from:day,until:'2027-01-31',decision:'Qualified',note:'Resolved'},'stock')
  s.op('Review supplier qualification',{id:q2,decision:'Approved',note:'Check'},'accounts')
  const agreement=s.op('Propose purchase agreement',{party,sku,qty:5,price:600,from:day,until:'2027-01-31',note:'Agreement'},'stock')
  s.op('Review purchase agreement',{id:agreement,decision:'Approved',note:'Check'},'accounts')
  const first=draft(3,{agreement}), second=draft(3,{agreement})
  s.post({type:'order',id:first},'stock')
  assert.throws(()=>s.post({type:'order',id:second},'stock'),/ceiling/)
  s.post({type:'cancelPO',id:first},'stock')
  s.post({type:'order',id:second},'stock')
  const existing = s.db.docs.filter(d=>d.type==='Purchase' && d.id!==second && !['Draft','Cancelled'].includes(d.status) && (d.orderedOn||d.date).startsWith(day.slice(0,7)) && (d.costCentre||'Operations')==='Operations').reduce((n,d)=>n+d.total,0)
  const b=s.op('Propose purchase budget',{period:day.slice(0,7),centre:'Operations',ceiling:existing+2000,note:'Approved ceiling'},'accounts')
  assert.throws(()=>s.op('Review purchase budget',{id:b,decision:'Approved',note:'Self'},'accounts'),/independent/)
  s.op('Review purchase budget',{id:b,decision:'Approved',note:'Check'})
  const third=draft(1)
  assert.throws(()=>s.post({type:'order',id:third},'stock'),/budget/)
  s.post({type:'cancelPO',id:second},'stock')
  s.post({type:'order',id:third},'stock')
})
