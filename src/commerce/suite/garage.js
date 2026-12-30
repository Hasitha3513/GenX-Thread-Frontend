import { batchBlocked } from '../../tyreProfile.js'
import { records, amount, get, ensure, choice, required, date, total, selling } from './core.js'
import { photo } from './stock.js'
const publicDesk = ['Sales', 'Customer']
export const jobs = ['Fitting', 'Alignment', 'Balancing', 'Puncture repair', 'Inspection', 'Retread', 'Other']
export const axleSize = (v, pos) => v.sizes?.[v.slots?.findIndex((row) => row.includes(pos))] || v.size
export function wheelSlots(v) {
  if (v.slots) return v.slots
  return Array.from({ length: v.axles }, (_, i) =>
    i && v.dual ? ['LO', 'LI', 'RI', 'RO'].map((k) => i + 1 + k) : [i + 1 + 'L', i + 1 + 'R'],
  ).concat(v.spare ? [['Spare']] : [])
}
export function positions(axles) {
  return Array.from({ length: axles }, (_, i) => [i + 1 + 'L', i + 1 + 'R']).flat()
}
export const mounted = (db, id) => records(db, 'fit').find((r) => r.unit === id && !r.removed)
export function lifetime(db, unit) {
  const fits = records(db, 'fit').filter((x) => x.unit === unit.id)
  const d = db.docs.find((d) => d.id === unit.invoice)
  const cost =
    (d?.lines.find((l) => l.id === unit.sku)?.price || 0) +
    total(
      records(db, 'service').filter((x) => x.unit === unit.id),
      'cost',
    )
  const usage = (kind) =>
    total(
      fits.filter((f) => f.measure === kind && f.position !== 'Spare'),
      (f) => (f.end ?? get(records(db, 'vehicle'), f.vehicle).meter) - f.start,
    )
  return { cost, km: usage('km'), hours: usage('hours'), fits }
}
const customer = ({ u, a, db }) => (u.role === 'Customer' ? u.id : get(db.customers, a.party).id)
export function checkSlot(rows, job, tech, slot, duration, bay) {
  const clock = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const start = clock(slot)
  ensure(
    /^([01]\d|2[0-3]):[0-5]\d$/.test(slot) && start + duration <= 1440,
    'Use a valid appointment within one day.',
  )
  const eq = (x, y) => x?.trim().toLowerCase() === y?.trim().toLowerCase()
  ensure(
    !rows('job').some(
      (j) =>
        j.id !== job.id &&
        j.visit === job.visit &&
        j.status === 'Assigned' &&
        (j.vehicle === job.vehicle || eq(j.technician, tech) || (bay && eq(bay, j.costing?.bay))) &&
        start < clock(j.slot) + (j.duration || 60) &&
        clock(j.slot) < start + duration,
    ),
    'Time overlaps another booking for this technician, vehicle or bay.',
  )
}
export const workshopActions = {
  'Try sample fitment': [
    [],
    ({ a, db, rows, execute, next }) => {
      const d = db.docs.find(
        (x) =>
          x.type === 'Sale' &&
          x.status === 'Completed' &&
          x.party === a.party &&
          x.date >= '2025-04-01' &&
          x.lines[0]?.parts?.length &&
          !x.lines[0].serials?.length &&
          !db.returns.some((r) => r.doc === x.id),
      )
      ensure(
        d && !rows('vehicle').some((v) => v.party === a.party),
        'Select a demo customer with an eligible completed sale and no vehicles.',
      )
      const l = d.lines[0],
        p = get(db.products, l.id)
      const op = (op, data) => execute({ ...data, type: 'operation', op })
      const unit = op('Register serial', {
        invoice: d.id,
        batch: l.parts[0].batch,
        serial: next('SAMPLE'),
        dot: '1225',
        warranty: 365,
      })
      const vehicle = op('Add vehicle', {
        party: a.party,
        name: next('DEMO'),
        model: p.category,
        axles: 2,
        size: p.size,
        measure: 'hours',
        meter: 500,
      })
      op('Fit tyre', { unit, vehicle, position: '1L' })
      op('Update meter', { id: vehicle, meter: 820 })
      op('Inspect tyre', { unit, depth: 12, pressure: 35, condition: 'Monitor', note: 'Sample reading' })
      return { id: vehicle }
    },
  ],
  'Add vehicle': [
    publicDesk,
    (ctx) => {
      const { a, rows, add } = ctx,
        name = required(a.name).toUpperCase()
      ensure(!rows('vehicle').some((x) => x.name === name), 'Registration already exists.')
      return add(
        'vehicle',
        {
          name,
          party: customer(ctx),
          model: required(a.model),
          size: required(a.size),
          axles: amount(a.axles, 1, 6),
          meter: amount(a.meter, 0),
          measure: choice(a.measure, ['km', 'hours']),
        },
        'VEH',
      )
    },
  ],
  'Update meter': [
    publicDesk,
    ({ a, u, find, add }) => {
      const v = find('vehicle')
      ensure(u.role !== 'Customer' || u.id === v.party)
      v.meter = amount(a.meter, v.meter)
      return add('reading', { vehicle: v.id, meter: v.meter })
    },
  ],
  'Fit tyre': [
    selling,
    ({ a, find, db, rows, add }) => {
      const v = find('vehicle', a.vehicle),
        x = find('unit', a.unit)
      ensure(
        x.party === v.party &&
          x.status === 'Issued' &&
          get(db.docs, x.invoice).status === 'Completed' &&
          !mounted(db, x.id),
        'Choose an unmounted, delivered tyre for this customer.',
      )
      ensure(!batchBlocked(get(db.batches, x.batch)), 'Batch recall or quality hold blocks fitting.')
      ensure(
        axleSize(v, a.position).toLowerCase() === get(db.products, x.sku).size.toLowerCase(),
        'Vehicle and tyre sizes must match.',
      )
      ensure(
        !rows('fit').some((f) => f.vehicle === v.id && !f.removed && f.position === a.position),
        'Remove the current tyre first.',
      )
      return add(
        'fit',
        {
          vehicle: v.id,
          position: choice(a.position, wheelSlots(v).flat()),
          unit: x.id,
          measure: v.measure,
          start: v.meter,
        },
        'FIT',
      )
    },
  ],
  'Remove tyre': [
    selling,
    ({ a, find, day }) => {
      const f = find('fit')
      ensure(!f.removed)
      return Object.assign(f, { removed: day, end: find('vehicle', f.vehicle).meter, note: required(a.note) })
    },
  ],
  'Inspect tyre': [
    selling,
    ({ a, find, add }) => {
      const x = find('unit', a.unit)
      ensure(
        x.status === 'Issued' &&
          a.depth !== '' &&
          Number.isFinite(+a.depth) &&
          +a.depth >= 0 &&
          +a.depth <= 200,
      )
      return add(
        'inspection',
        {
          unit: x.id,
          depth: +a.depth,
          pressure: amount(a.pressure, 0, 1000),
          condition: choice(a.condition, ['Monitor', 'Service', 'Replace']),
          note: required(a.note),
          photo: photo(a.photo),
        },
        'INSP',
      )
    },
  ],
  'Record work': [
    selling,
    ({ a, find, db, add }) => {
      const x = find('unit', a.unit)
      ensure(x.status === 'Issued')
      ensure(a.service !== 'Retread' || !mounted(db, x.id), 'Remove the tyre before retreading.')
      return add(
        'service',
        { unit: x.id, service: choice(a.service, jobs), cost: amount(a.cost, 0), note: required(a.note) },
        'WORK',
      )
    },
  ],
  'Book service': [
    publicDesk,
    (ctx) => {
      const { a, find, day, add } = ctx,
        v = find('vehicle', a.vehicle)
      ensure(v.party === customer(ctx), 'Select a vehicle for this customer.')
      return add(
        'job',
        {
          vehicle: v.id,
          party: v.party,
          service: choice(a.service, jobs),
          location: required(a.location),
          visit: date(a.visit, day),
          mode: choice(a.mode, ['Workshop', 'Mobile']),
          status: 'Booked',
        },
        'JOB',
      )
    },
  ],
  'Assign technician': [
    selling,
    ({ a, find, rows }) => {
      const x = find('job'),
        technician = required(a.technician),
        slot = required(a.slot)
      ensure(
        x.status === 'Booked' &&
          !rows('job').some(
            (j) =>
              j.technician === technician &&
              j.visit === x.visit &&
              j.slot === slot &&
              j.status === 'Assigned',
          ),
        'Check job status and technician availability.',
      )
      const duration = amount(a.duration ?? 60, 1, 1440) + amount(a.travelMinutes ?? 0, 0, 720)
      checkSlot(rows, x, technician, slot, duration)
      return Object.assign(x, { technician, slot, duration, status: 'Assigned' })
    },
  ],
  'Complete job': [
    selling,
    ({ a, find, day, cash, add, rows }) => {
      const r = find('job')
      ensure(r.status === 'Assigned' && r.visit <= day, 'Assign a technician and wait until the visit date.')
      const price = amount(a.amount, 0)
      if (a.unit) {
        const x = find('unit', a.unit)
        ensure(x.status === 'Issued' && x.party === r.party)
        ensure(
          r.service !== 'Retread' || !rows('fit').some((f) => f.unit === x.id && !f.removed),
          'Remove the tyre before retreading.',
        )
        add(
          'service',
          { unit: x.id, service: r.service, cost: price, note: r.id + ' · ' + required(a.note) },
          'WORK',
        )
      }
      if (r.costing) {
        const c = r.costing
        const labour = a.labourMode === 'Payroll' ? 0 : c.labour
        const cost = amount(a.actual || c.parts + labour + c.travel, 0)
        r.actual = cost
        r.labourMode = a.labourMode || 'Direct'
        if (cost) cash(-cost, 'Expense', r.id, 'Cash', 'Service cost · ' + r.service)
      }
      cash(price, 'Other income', r.id, 'Cash', 'Service · ' + r.service)
      return Object.assign(r, { completed: day, note: required(a.note), amount: price, status: 'Completed' })
    },
  ],
  'Cancel booking': [
    publicDesk,
    ({ a, u, find }) => {
      const x = find('job')
      ensure(['Booked', 'Assigned'].includes(x.status) && (u.role !== 'Customer' || x.party === u.id))
      if (x.costing?.part) find('part', x.costing.part).qty += x.costing.qty
      return Object.assign(x, { status: 'Cancelled', note: required(a.note) })
    },
  ],
  'Issue buyback': [
    selling,
    ({ a, db, rows, add }) => {
      const serial = required(a.serial).toUpperCase()
      ensure(!rows('buyback').some((x) => x.serial === serial), 'Already valued.')
      const party = get(db.customers, a.party).id,
        x = rows('unit').find((x) => x.serial === serial)
      if (x) {
        ensure(
          x.party === party && x.status === 'Issued' && !mounted(db, x.id),
          'Check ownership and remove tyre first.',
        )
        ensure(
          !rows('claim').some((c) => c.unit === x.id && c.status !== 'Declined'),
          'Resolve warranty first.',
        )
        x.status = 'Bought back'
      }
      return add(
        'buyback',
        { serial, party, value: amount(a.value), note: required(a.note), status: 'Available' },
        'BUY',
      )
    },
  ],
}
