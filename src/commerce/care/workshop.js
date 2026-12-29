import { get, records, ensure, amount, required, choice, selling, date } from '../suite/core.js'
import { photo } from '../suite/stock.js'
import { batchBlocked } from '../../tyreProfile.js'
import { addDays } from '../orders.js'
import { sizeKey } from './matching.js'
export const fitted = (db) => records(db, 'fit').filter((f) => !f.removed && f.position !== 'Spare')
const current = (db, id) => get(fitted(db), id)
export const serial = (db, f) => get(records(db, 'unit'), f.unit).serial
export const vehicle = (db, f) => get(records(db, 'vehicle'), f.vehicle)
export const fitName = (db, f) => [vehicle(db, f).name, f.position, serial(db, f)].join(' · ')
export function wearPlan(db, f, day, usage) {
  const v = vehicle(db, f)
  const rows = records(db, 'inspection').filter(
    (x) => x.fit === f.id && x.measure === v.measure && Number.isFinite(x.meter) && x.meter >= f.start,
  )
  const last = rows[0],
    base = rows.find((x) => x.meter < last.meter)
  const scheduled = records(db, 'reviewPlan').find((x) => x.fit === f.id && !x.closed)
  const action = last?.condition === 'Replace' || last?.condition === 'Service' || last?.depth <= last?.limit
  const out = {
    last,
    scheduled,
    measure: v.measure,
    meter: v.meter,
    state: action ? 'Review now' : !last ? 'No survey' : !base ? 'Baseline only' : 'No measurable wear',
  }
  if (!base || base.depth <= last.depth) return out
  const rate = (base.depth - last.depth) / (last.meter - base.meter)
  const target = last.meter + Math.floor(Math.max(0, last.depth - last.limit) / rate)
  const remaining = Math.max(0, target - v.meter)
  const days = usage > 0 ? Math.floor(remaining / usage) : null
  return {
    ...out,
    target,
    rate,
    remaining,
    state: action || !remaining ? 'Review now' : 'Projected',
    due: days !== null && days < 36500 ? addDays(day, days) : null,
  }
}
export const activeSensors = (db) =>
  records(db, 'sensor').filter((x) => !x.retired && fitted(db).some((f) => f.id === x.fit))
export const sensorState = (db, x) => records(db, 'sensorReading').find((r) => r.sensor === x.id)
export const damageTypes = [
  'Cut or crack',
  'Bulge',
  'Object in tread',
  'Uneven wear',
  'Sidewall mark',
  'Other',
]
export const pairs = (db) =>
  fitted(db)
    .filter((f) => /[LR]I$/.test(f.position))
    .map((left) => [
      left,
      fitted(db).find(
        (right) => right.vehicle === left.vehicle && right.position === left.position.slice(0, -1) + 'O',
      ),
    ])
function decimal(v, min, max) {
  ensure(
    String(v ?? '').trim() && Number.isFinite(+v) && +v >= min && +v <= max,
    'Check the measurement range.',
  )
  return +v
}
export const workshopChecks = {
  'Schedule tyre review': [
    selling,
    ({ a, db, day, add }) => {
      const f = current(db, a.fit)
      ensure(!wearPlan(db, f, day).scheduled, 'A review is already scheduled for this fitment.')
      return add(
        'reviewPlan',
        {
          fit: f.id,
          unit: f.unit,
          measure: f.measure,
          at: amount(a.at, vehicle(db, f).meter),
          due: date(a.due, day),
          task: choice(a.task, ['Inspect', 'Replace', 'Check pressure']),
          note: required(a.note),
        },
        'PLAN',
      )
    },
  ],
  'Complete tyre review': [
    selling,
    ({ find, a, day, u }) => {
      const x = find('reviewPlan')
      ensure(!x.closed)
      return Object.assign(x, { closed: day, outcome: required(a.note), closedBy: u.id })
    },
  ],
  'Pair TPMS sensor': [
    selling,
    ({ a, db, add }) => {
      const f = current(db, a.fit),
        code = required(a.code).toUpperCase()
      ensure(
        !activeSensors(db).some((x) => x.code === code || x.fit === f.id),
        'Sensor or wheel is already paired.',
      )
      const low = decimal(a.low, 0.1, 999),
        high = decimal(a.high, 0.1, 1000)
      ensure(high > low, 'Upper bound must exceed lower bound.')
      return add('sensor', { code, fit: f.id, low, high, source: required(a.source) }, 'TPMS')
    },
  ],
  'Unpair sensor': [
    selling,
    ({ find, day, a }) => {
      const x = find('sensor')
      ensure(!x.retired)
      return Object.assign(x, { retired: day, reason: required(a.note) })
    },
  ],
  'Log pressure': [
    selling,
    ({ a, db, add }) => {
      const x = get(activeSensors(db), a.sensor)
      const psi = decimal(a.psi, 0, 2000),
        temp = decimal(a.temp, -100, 300),
        battery = amount(a.battery, 0, 100)
      return add(
        'sensorReading',
        {
          sensor: x.id,
          psi,
          temp,
          battery,
          state: psi < x.low ? 'Low' : psi > x.high ? 'High' : 'Within range',
        },
        'PSI',
      )
    },
  ],
  'Check dual wheels': [
    selling,
    ({ a, db, add }) => {
      const pair = pairs(db).find(([i, o]) => i.id === a.inner && o && o.id === a.outer)
      ensure(pair, 'Both tyres must be fitted on the same side of a dual axle.')
      const [first, second] = pair.map((f) => get(records(db, 'unit'), f.unit))
      const [x, y] = [first, second].map((u) => get(db.products, u.sku))
      const left = decimal(a.left, 1, 100000),
        right = decimal(a.right, 1, 100000),
        tolerance = decimal(a.tolerance, 0, 10000)
      const difference = Math.abs(Math.round(left * 100) - Math.round(right * 100)) / 100
      const reason = []
      if (sizeKey(x.size) !== sizeKey(y.size) || !x.construction || x.construction !== y.construction)
        reason.push('Size or construction')
      if (x.brand !== y.brand || x.name !== y.name || x.rating !== y.rating || x.tread !== y.tread)
        reason.push('Different specification')
      if ([first, second].some((u) => batchBlocked(get(db.batches, u.batch)))) reason.push('Batch blocked')
      if (difference > tolerance) reason.push('Circumference difference')
      return add(
        'pairCheck',
        {
          inner: a.inner,
          outer: a.outer,
          left,
          right,
          tolerance,
          difference,
          source: required(a.source),
          state: reason.length ? reason.join(', ') : 'Within entered limits',
        },
        'DUAL',
      )
    },
  ],
  'Record tyre damage': [
    selling,
    ({ a, db, add }) => {
      const x = get(records(db, 'unit'), a.unit)
      ensure(x.status === 'Issued' || x.status === 'In stock', 'Select a stock or issued serial.')
      const image = photo(a.photo)
      ensure(image, 'Attach the inspection photo.')
      return add(
        'damageCase',
        {
          unit: x.id,
          photo: image,
          x: decimal(a.x, 0, 100),
          y: decimal(a.y, 0, 100),
          area: choice(a.area, ['Sidewall', 'Tread', 'Shoulder', 'Bead']),
          symptom: choice(a.symptom, damageTypes),
          note: required(a.note),
          status: 'Review required',
        },
        'DMG',
      )
    },
  ],
  'Record technician decision': [
    selling,
    ({ find, a, day, u }) => {
      const r = find('damageCase')
      ensure(r.status === 'Review required')
      return Object.assign(r, {
        status: choice(a.decision, [
          'Further inspection',
          'Repair requested',
          'Replace requested',
          'Refer to warranty',
        ]),
        decision: required(a.note),
        reviewed: day,
        reviewer: u.id,
      })
    },
  ],
}
