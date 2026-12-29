import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, transact, profile } from '../src/commerce/domain.js'
import { staffStatus, loginScope } from '../src/commerce/hr/permissions.js'
import { records } from '../src/commerce/suite/core.js'
import { entitled } from '../src/commerce/advanced/planning.js'

const day = '2026-12-29',
  admin = { id: 'admin', role: 'Manager' }
const update = 'Change employee access',
  create = 'Add employee login'
function setup() {
  let db = seed()
  const op = (op, a = {}, u = admin, date = day) => {
    const r = transact(db, u, { ...a, type: 'operation', op }, date)
    db = r.db
    return r.ref
  }
  op('Create sample team')
  const [p, q] = records(db, 'employee')
  const initial = {
    login: 'kavi',
    role: 'Sales',
    employee: p.id,
    mode: 'Read and write',
    state: 'Active',
    note: 'Appointed',
  }
  const account = () => records(db, 'staff').find((x) => x.login === 'staff-kavi')
  const edit = (params = {}) =>
    op(update, {
      ...initial,
      role: account().role,
      id: account().id,
      version: account().accessVersion || 0,
      ...params,
    })
  const user = () => ({ id: 'staff-kavi', role: account().role, scope: loginScope(account()) })
  return {
    op,
    p,
    q,
    initial,
    account,
    edit,
    user,
    get db() {
      return db
    },
  }
}
test('ERP creation requires active HR employment and a manager, uses HR identity, and prevents duplicate login or rebinding', () => {
  const s = setup()
  for (const options of [
    { employee: '' },
    { employee: 'EMP-MISSING' },
    { role: 'Manager' },
    { login: '?' },
    { note: '' },
    { policy: { days: [] } },
    { policy: { denied: ['op:Exit employee'] } },
    { policy: { from: day, until: '2026-12-01' } },
    { policy: { start: '19:00' } },
    { policy: { department: 'HR' } },
  ]) {
    assert.throws(() => s.op(create, { ...s.initial, ...options }))
  }
  assert.throws(() => s.op(create, s.initial, { id: 'hr', role: profile.hr.role }))
  s.op(create, { ...s.initial, name: 'Fake' })
  assert.equal(s.account().name, s.p.name)
  assert.throws(() => s.op(create, { ...s.initial, employee: s.q.id, login: 'KAVI' }))
  assert.throws(() => s.op(create, { ...s.initial, login: 'another' }))
  assert.throws(() => s.edit({ employee: s.q.id }))
  assert.throws(() => s.edit({ version: 0 }))
  assert.throws(() => s.edit({ role: 'Employee' }))
})
test('Branch, profile, contract, site, weekday, overnight and allowed period affect actual access', () => {
  const s = setup()
  s.op(create, {
    ...s.initial,
    policy: {
      site: 'Depot',
      department: 'Warehouse',
      days: ['Tue'],
      start: '21:00',
      end: '03:00',
      from: day,
      until: '2027-01-01',
    },
  })
  const status = (d, t) => staffStatus(s.db, s.account(), d, t)
  assert.equal(status(day, '21:00'), 'Active')
  assert.equal(status(day, '20:59'), 'Outside hours')
  assert.equal(status('2026-12-30', '02:59'), 'Active')
  assert.equal(status('2026-12-30', '03:00'), 'Outside workdays')
  assert.match(status('2026-12-28', '22:00'), /Starts/)
  assert.equal(status('2027-01-02', '01:00'), 'Expired')
  const job = records(s.db, 'employment').find((x) => x.employee === s.p.id)
  job.department = 'Sales'
  assert.equal(status(day, '22:00'), 'Department changed')
  job.department = 'Warehouse'
  job.site = 'Workshop'
  assert.equal(status(day, '22:00'), 'Site changed')
  job.site = 'Depot'
  job.until = '2026-12-28'
  assert.equal(status(day, '22:00'), 'Contract ended')
  s.db.branchId = 'Other'
  assert.equal(status(day, '22:00'), 'Different branch')
})
test('Action blocks and view-only controls apply to transactions, invalidate old sessions, and leave audit records', () => {
  const s = setup()
  s.op(create, { ...s.initial, role: 'HR', policy: { denied: ['op:Mark shift'] } })
  const first = s.user(),
    data = {
      employee: s.p.id,
      shift: '2026-12-27',
      status: 'Present',
      start: '08:00',
      end: '17:00',
      pause: 60,
    }
  assert.throws(() => s.op('Mark shift', data, first), /disabled/)
  s.edit({ mode: 'View only' })
  assert.throws(() => s.op('Mark shift', data, first), /changed/)
  assert.throws(() => s.op('Mark shift', data, s.user()), /view-only/)
  s.edit()
  s.op('Mark shift', data, s.user())
  s.edit({ role: 'Sales', policy: { denied: ['customer'] } })
  assert.throws(() => transact(s.db, s.user(), { type: 'customer', name: 'Staff sale' }, day), /disabled/)
  s.edit({ state: 'Disabled' })
  assert.throws(() => transact(s.db, s.user(), { type: 'customer' }, day), /changed/)
  assert.equal(records(s.db, 'staffPermission').length, 5)
})
test('An old free-text account stays blocked until explicitly linked. Employee exit removes both ERP and portal access', () => {
  const s = setup()
  s.db.ops.push({
    kind: 'staff',
    id: 'old',
    login: 'staff-kavi',
    name: 'old',
    role: 'Accounts',
    active: true,
    branch: 'HQ',
  })
  const request = { branch: 'HQ', recipient: 'old' }
  assert.equal(entitled(s.db, request, day), false)
  s.edit()
  assert.ok(entitled(s.db, request, day))
  s.op('Enable self service', { id: s.p.id, login: 'own' })
  assert.equal(records(s.db, 'staff').filter((x) => x.active).length, 2)
  s.op('Exit employee', { id: s.p.id, exit: day, note: 'Transferred' })
  assert(!entitled(s.db, request, day))
  assert.equal(records(s.db, 'staff').filter((x) => x.active).length, 0)
  assert.throws(() => s.edit())
  assert.throws(() => s.op('Enable self service', { id: s.p.id, login: 'former' }))
})
