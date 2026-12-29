import { get, choice, required, amount, ensure, selling, supply, records, total } from '../suite/core.js'
export { wheelSlots } from '../suite/garage.js'
import { checkSlot, wheelSlots } from '../suite/garage.js'
function direct(db, batch) {
  const out = []
  for (const d of db.docs.filter((x) => x.type === 'Sale' && x.status !== 'Cancelled')) {
    const exchanges = db.returns.filter((r) => r.doc === d.id && r.status === 'Approved' && r.exchange)
    const replacements = records(db, 'claim').filter(
      (c) =>
        c.invoice === d.id &&
        c.replacement &&
        records(db, 'unit').some((t) => t.serial === c.replacement && t.batch === batch),
    )
    const qty =
      total([...d.lines, ...exchanges], (l) =>
        total(
          (l.parts || []).filter((x) => x.batch === batch),
          'qty',
        ),
      ) + replacements.length
    if (qty) {
      const units = records(db, 'unit').filter((t) => t.invoice === d.id && t.batch === batch)
      const fitted = records(db, 'fit')
        .filter((f) => !f.removed && units.some((u) => u.id === f.unit))
        .map((f) => records(db, 'vehicle').find((v) => v.id === f.vehicle)?.name)
      out.push({
        id: d.id,
        name: [d.name, ...fitted].join(' · '),
        qty,
        phone: d.phone,
        serials: units.map((x) => x.serial),
      })
    }
  }
  return out
}
export function affected(db, batch) {
  const remote = records(db, 'recall').find((x) => x.batch === batch)?.linked || []
  return [...direct(db, batch), ...remote]
}
// A transfer creates a new local lot. Traverse receipt edges in both directions,
// including multiple transfers and split receipts, without equating local lot IDs.
export function refreshHolds(root) {
  if (!root.branches?.length) return
  const branches = [root, ...root.branches],
    key = (b, id) => (b.branchId || 'HQ') + '/' + id,
    edges = new Map()
  function link(a, b) {
    if (!edges.has(a)) edges.set(a, new Set())
    edges.get(a).add(b)
  }
  for (const t of records(root, 'transfer'))
    for (const r of t.receipts || []) {
      const left = t.source + '/' + t.lot,
        right = t.destination + '/' + r.batch
      link(left, right)
      link(right, left)
    }
  const lots = new Map()
  for (const b of branches)
    for (const l of b.batches) {
      lots.set(key(b, l.id), [b, l])
      if (l.inherited) {
        delete l.inherited
        delete l.recall
      }
    }
  for (const b of branches)
    for (const r of records(b, 'recall').filter((r) => r.status === 'Open')) {
      const start = key(b, r.batch),
        found = new Set([start])
      for (const n of found) for (const x of edges.get(n) || []) found.add(x)
      found.delete(start)
      r.linked = []
      for (const n of found) {
        if (!lots.has(n)) continue
        const [branch, lot] = lots.get(n)
        if (!lot.recall) {
          lot.inherited = true
          lot.recall = (b.branchId || 'HQ') + '/' + r.id
        }
        r.linked.push(
          ...direct(branch, lot.id).map((d) => ({
            ...d,
            id: n + '/' + d.id,
            name: (branch.branchName || 'HQ') + ' · ' + d.name,
          })),
        )
      }
    }
}
export const serviceActions = {
  'Recall batch': [
    supply,
    ({ a, db, add }) => {
      const lot = get(db.batches, a.batch)
      ensure(!lot.recall, 'This lot is already blocked.')
      const recall = add(
        'recall',
        { batch: lot.id, note: required(a.note), status: 'Open', contacts: {} },
        'RC',
      )
      lot.recall = recall.id
      return recall
    },
  ],
  'Log recall response': [
    supply,
    ({ db, a, find, day }) => {
      const r = find('recall')
      ensure(r.status === 'Open', 'Recall closed.')
      const d = get(affected(db, r.batch), a.doc)
      r.contacts[d.id] = {
        day,
        status: choice(a.status, ['Contacted', 'Returned', 'Checked']),
        note: required(a.note),
      }
      return r
    },
  ],
  'Close recall': [
    [],
    ({ a, db, find, day }) => {
      const x = find('recall'),
        lot = get(db.batches, x.batch)
      ensure(
        lot.recall === x.id &&
          affected(db, x.batch).every((d) => ['Returned', 'Checked'].includes(x.contacts[d.id]?.status)),
        'Resolve the traced invoices before release.',
      )
      x.decision = required(a.note)
      x.closed = day
      x.status = 'Closed'
      delete lot.recall
      return x
    },
  ],
  'Wheel layout': [
    selling,
    ({ find, rows, a }) => {
      const v = find('vehicle'),
        layout = { dual: a.rear === 'Dual', spare: a.spare === 'Yes' }
      ensure(!v.slots, 'Use the verified axle plan for this vehicle.')
      const valid = wheelSlots({ ...v, ...layout }).flat()
      ensure(
        !rows('fit').some((f) => !f.removed && f.vehicle === v.id && !valid.includes(f.position)),
        'Remove affected tyres before changing the layout.',
      )
      return Object.assign(v, layout)
    },
  ],
  'Plan maintenance': [
    selling,
    ({ a, find, rows, add }) => {
      const v = find('vehicle', a.vehicle),
        task = choice(a.task, ['Inspection', 'Rotation']),
        interval = amount(a.interval)
      ensure(
        !rows('maintenance').some((x) => x.vehicle === v.id && x.task === task),
        'This vehicle already has a plan for this task.',
      )
      return add(
        'maintenance',
        { vehicle: v.id, task, interval, next: v.meter + interval, history: [] },
        'MT',
      )
    },
  ],
  'Log maintenance': [
    selling,
    ({ a, find, day, u }) => {
      const x = find('maintenance'),
        v = find('vehicle', x.vehicle)
      v.meter = amount(a.meter, v.meter)
      x.history.unshift({ day, user: u.id, meter: v.meter, note: required(a.note) })
      x.next = v.meter + x.interval
      return x
    },
  ],
  'Partial award': [
    [],
    ({ a, find, day }) => {
      const x = find('claim'),
        cost = amount(a.cost),
        rate = amount(a.rate, 1, 99)
      const unit = find('unit', x.unit)
      ensure(
        x.status === 'Inspected' && unit.status === 'Issued' && unit.invoice === x.invoice,
        'Inspect a current warranty claim first.',
      )
      const covered = Math.round((cost * rate) / 100)
      return Object.assign(x, {
        award: { cost, rate, covered, customer: cost - covered, day },
        decision: required(a.note),
        status: 'Supplier pending',
      })
    },
  ],
  'Add workshop part': [
    selling,
    ({ a, add }) => add('part', { name: required(a.name), qty: amount(a.qty), cost: amount(a.cost) }, 'PT'),
  ],
  'Cost job': [
    selling,
    ({ find, rows, a }) => {
      const job = find('job'),
        bay = required(a.bay)
      ensure(job.status === 'Assigned' && !job.costing, 'Select an assigned job without costs.')
      ensure(
        !rows('job').some(
          (j) =>
            j.status === 'Assigned' && j.visit === job.visit && j.slot === job.slot && j.costing?.bay === bay,
        ),
        'Bay already occupied.',
      )
      const part = a.part ? find('part', a.part) : null,
        qty = part ? amount(a.qty, 1, part.qty) : 0
      if (part) part.qty -= qty
      const parts = qty * (part?.cost || 0),
        hours = amount(a.hours, 0),
        labour = hours * amount(a.rate, 0),
        travel = amount(a.travel, 0)
      job.duration = Math.max(job.duration || 60, hours * 60)
      checkSlot(rows, job, job.technician, job.slot, job.duration, bay)
      job.costing = { bay, part: part?.id, qty, parts, hours, labour, travel, total: parts + labour + travel }
      return job
    },
  ],
}
