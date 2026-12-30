import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, seed, profile, transact } from '../src/commerce/domain.js'
import { records } from '../src/commerce/suite/core.js'
import { fitted, wearPlan, sensorState, activeSensors, pairs } from '../src/commerce/care/workshop.js'
function setup() {
  let db = seed()
  const post = (data, id = 'admin') => {
    const res = transact(db, { id, role: profile[id].role }, data, dateKey())
    db = res.db
    return res.ref
  }
  const op = (op, a, who) => post({ ...a, type: 'operation', op }, who)
  return {
    get db() {
      return db
    },
    post,
    op,
  }
}
test('Meter estimates account for new machine hours, one active plan and independent technician decisions', () => {
  const s = setup()
  s.op('Try sample fitment', {
    party: s.db.docs.find((x) => x.type === 'Sale' && x.status === 'Completed').party,
  })
  const f = fitted(s.db)[0]
  for (const meter of [850, 900])
    s.op('Site survey', {
      id: f.unit,
      meter,
      site: 'Yard',
      readings: meter === 850 ? '11,12,11' : '10,11,10',
      limit: 6,
      pressure: 31,
      condition: 'Monitor',
      note: 'Test',
    })
  const x = wearPlan(s.db, f, dateKey(), 8)
  assert.equal(x.remaining, 200)
  assert.equal(x.target, 1100)
  assert.equal(x.due, dateKey(25))
  const plan = { fit: f.id, at: 1100, due: x.due, task: 'Inspect', note: 'Check tread' }
  const id = s.op('Schedule tyre review', plan)
  assert.throws(() => s.op('Schedule tyre review', plan))
  s.op('Update meter', { id: f.vehicle, meter: 1120 })
  assert.equal(wearPlan(s.db, f, dateKey(), 8).state, 'Review now')
  s.op('Complete tyre review', { id, note: 'Inspected' })
  const request = { unit: f.unit, x: 32, y: 20, area: 'Bead', symptom: 'Other', note: 'Test' }
  assert.throws(() => s.op('Record tyre damage', request))
  const damage = s.op('Record tyre damage', { ...request, photo: 'data:image/png;base64,AA==' })
  s.op('Record technician decision', { id: damage, decision: 'Refer to warranty', note: 'Check' })
  assert.equal(records(s.db, 'damageCase')[0].status, 'Refer to warranty')
})
test('Sensor pairing is unique, measurements checked and removed tyre stops receiving readings', () => {
  const s = setup()
  s.op('Try sample fitment', {
    party: s.db.docs.find((x) => x.type === 'Sale' && x.status === 'Completed').party,
  })
  const f = fitted(s.db)[0]
  const input = { fit: f.id, code: 'TP55', low: 30, high: 36, source: 'Test only' }
  assert.throws(() => s.op('Pair TPMS sensor', input, 'stock'))
  const sensor = s.op('Pair TPMS sensor', input)
  assert.throws(() => s.op('Pair TPMS sensor', input))
  const data = { sensor, psi: 29, temp: 20, battery: 86 }
  s.op('Log pressure', data)
  assert.equal(sensorState(s.db, activeSensors(s.db)[0]).state, 'Low')
  s.op('Remove tyre', { id: f.id, note: 'Change' })
  assert.equal(activeSensors(s.db).length, 0)
  assert.throws(() => s.op('Log pressure', data))
})
test('Dual pair requires two distinct positions, same axle and explicit tolerance', () => {
  const s = setup(),
    p = s.db.products[0]
  const units = [1, 2].map((i) =>
    s.op('Register serial', { batch: 'OPEN-' + p.id, serial: 'DUAL' + i, dot: '1225', warranty: 365 }),
  )
  s.post({ type: 'Sale', party: 'customer', method: 'Cash', lines: [{ id: p.id, qty: 2 }] })
  const vehicle = s.op('Add vehicle', {
    name: 'Truck',
    model: 'Rig',
    size: p.size,
    party: 'customer',
    axles: 2,
    meter: 0,
    measure: 'km',
  })
  s.op('Verify axle plan', {
    id: vehicle,
    template: 'Trailer',
    sizes: Array(3).fill(p.size).join(','),
    source: 'test',
  })
  units.forEach((unit, i) => s.op('Fit tyre', { unit, vehicle, position: ['1LI', '1LO'][i] }))
  const [[i, o]] = pairs(s.db)
  const pair = { inner: i.id, outer: o.id, left: 1400, right: 1410, tolerance: 4, source: 'Test' }
  assert.throws(() => s.op('Check dual wheels', { ...pair, outer: i.id }))
  s.op('Check dual wheels', pair)
  assert.match(records(s.db, 'pairCheck')[0].state, /Circumference/)
})
