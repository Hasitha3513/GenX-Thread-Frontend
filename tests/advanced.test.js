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
test('G06-G08 transaction retries, stale revisions, named operator permissions and change history', () => {
  const s = setup(),
    a = { requestId: 'A', expectedRevision: 0 }
  const id = s.sale(a)
  assert.equal(s.sale(a), id)
  assert.throws(() => s.sale({ ...a, requestId: 'B' }), /Stale/)
  assert.equal(s.db.audit.length, 1)
  assert.ok(s.db.audit[0].changes.some((x) => x[0].includes(id)))
  const emp = s.op('Add employee login', { login: 'nia', name: 'Nia', role: 'Sales', mode: 'View only' })
  const u = { id: 'staff-nia', role: 'Sales' }
  assert.throws(() => s.post({ type: 'customer', name: 'Demo' }, u), /view-only/)
  s.op('Change employee access', { id: emp, role: 'Inventory', mode: 'Read and write', state: 'Active' })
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
