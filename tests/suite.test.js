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
