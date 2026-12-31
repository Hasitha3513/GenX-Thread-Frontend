import {
  clean,
  active,
  check,
  choice,
  date,
  dated,
  distinct,
  get,
  group,
  I,
  link,
  number,
  overlap,
  S,
  text,
  vnum as n,
  type DB,
  type Fields,
  type Flow,
  type Source,
} from './model.ts'
const fleet = group('Fleet & warehouse', I),
  vehicle = link('vehicle', 'Vehicle'),
  driver = link('agent', 'Delivery agent'),
  batch = link('batch', 'Stock batch')
const licence = choice('category', 'Licence class', 'Light', 'Heavy', 'Machinery')
function available(db: DB, v: Fields) {
  const reg = active(db, 'M24.01').find(
    (x) =>
      x.values.vehicle === v.vehicle &&
      clean(x.values.start) <= clean(v.start) &&
      clean(x.values.end) >= clean(v.end),
  )
  check(
    reg && clean(reg.values.insurance) >= clean(v.end) && clean(reg.values.revenue) >= clean(v.end),
    'Registration, insurance and revenue licence must cover the trip.',
  )
  const driver = active(db, 'M24.02').find(
    (x) =>
      x.values.agent === v.agent &&
      x.values.category === reg.values.category &&
      clean(x.values.start) <= clean(v.start) &&
      clean(x.values.end) >= clean(v.end),
  )
  check(driver, 'A current driver qualification matching the vehicle class is required.')
  check(
    !active(db, 'M25.05').some((x) => x.values.vehicle === v.vehicle && overlap(x.values, v)),
    'Vehicle is scheduled for maintenance.',
  )
  check(
    !db.ops.some(
      (x) =>
        x.kind === 'control' &&
        'flow' in x &&
        x.flow === 'M24.09' &&
        'values' in x &&
        (x.values as Fields).vehicle === v.vehicle &&
        ['Pending', 'Approved'].includes(x.status || ''),
    ),
    'Vehicle is on safety hold pending clearance.',
  )
  check(
    n(v, 'weight') <= n(reg.values, 'weight') && n(v, 'volume') <= n(reg.values, 'volume'),
    'Load exceeds vehicle weight or volume.',
  )
  return { Registration: reg.reference, Qualification: driver.reference }
}
export function checkDispatch(db: DB, d: Source, day: string) {
  const item = active(db, 'M24.04').find((x) => x.values.delivery === d.id)
  if (!item) {
    check(
      !active(db, 'M24.01').some(
        (x) => x.values.rule === 'Require manifests' && clean(x.values.start) <= day,
      ),
      'An approved fleet manifest is required before dispatch.',
    )
    return
  }
  const v = item.values
  check(
    d.agent === v.agent && day >= clean(v.start) && day <= clean(v.end),
    'Refresh the manifest for this agent and trip date.',
  )
  available(db, v)
}
export const logisticsFlows: Flow[] = [
  fleet(
    'M24.01',
    'Fleet documents',
    'Track insurance, revenue licence and capacity. Require manifests to enable dispatch checks across the branch.',
    [
      vehicle,
      licence,
      ...dated,
      date('insurance', 'Insurance expires'),
      date('revenue', 'Revenue licence expires'),
      number('weight', 'Payload kg', 1),
      number('volume', 'Capacity litres', 1),
      choice('rule', 'Branch dispatch', 'Managed trips only', 'Require manifests'),
    ],
    ({ v, active, day }) => {
      distinct(active('M24.01'), v, 'vehicle', true)
      const expiry = [clean(v.end), clean(v.insurance), clean(v.revenue)].sort()[0] || ''
      check(expiry >= day && expiry >= clean(v.start), 'Expired vehicle documents.')
      return { 'Next expiry': expiry, Class: clean(v.category) }
    },
  ),
  fleet(
    'M24.02',
    'Driver qualification',
    'Verify class and validity for an active delivery agent. Enter a masked licence reference.',
    [driver, licence, text('permit', 'Masked permit reference'), ...dated],
    ({ v, active, day }) => {
      distinct(
        active('M24.02').filter((x) => x.values.category === v.category),
        v,
        'agent',
        true,
      )
      check(clean(v.end) >= day, 'Expired permit.')
      return { Driver: clean(v.agent), Through: clean(v.end) }
    },
  ),
  fleet(
    'M24.04',
    'Trip manifest',
    'Reserve a qualified driver and vehicle for an open delivery. The checks run again on dispatch.',
    [
      link('delivery', 'Delivery order'),
      driver,
      vehicle,
      ...dated,
      number('weight', 'Loaded kg', 1),
      number('volume', 'Load volume in litres', 1),
    ],
    ({ db, v, active, day, unique }) => {
      const d = get(db.docs, v.delivery)
      check(
        d.agent === v.agent && d.route !== 'On road' && clean(v.end) >= day,
        'Select the assigned agent and an upcoming load.',
      )
      unique('delivery')
      const open = active('M24.04').filter(
        (x) => !['Completed', 'Cancelled'].includes(get(db.docs, x.values.delivery).status || ''),
      )
      for (const k of ['agent', 'vehicle']) distinct(open, v, k, true)
      return { ...available(db, v), Order: d.id }
    },
    {
      roles: [...I, ...S],
      finish: ({ db, v }) =>
        check(
          get(db.docs, v.delivery).route !== 'On road',
          'Finish or fail this trip before releasing the manifest.',
        ),
    },
  ),
  fleet(
    'M24.06',
    'Fuel log',
    'Compare successive odometer readings and fuel use. Record the cost separately from manual expense claims.',
    [vehicle, number('meter', 'Odometer', 1), number('litres', 'Litres', 1), number('value', 'Fuel cost', 1)],
    ({ db, v, active }) => {
      const last = active('M24.06').find((x) => x.values.vehicle === v.vehicle)
      const start = last ? n(last.values, 'meter') : get(db.ops, v.vehicle).meter || 0
      const delta = n(v, 'meter') - start
      check(delta > 0, 'Mileage must advance.')
      return {
        Distance: delta,
        'km per litre': Math.round((delta * 100) / n(v, 'litres')) / 100,
        'LKR per km': Math.round((n(v, 'value') * 100) / delta) / 100,
      }
    },
    { permanent: true },
  ),
  fleet(
    'M24.09',
    'Vehicle incident',
    'An open incident blocks managed trips. Close only with independent inspection and repair evidence.',
    [
      vehicle,
      date('occurred', 'Incident date'),
      text('claim', 'Insurer claim'),
      number('loss', 'Estimated loss'),
      number('covered', 'Insurer estimate'),
    ],
    ({ v, day, unique }) => {
      unique('claim')
      check(clean(v.occurred) <= day && n(v, 'covered') <= n(v, 'loss'), 'Check incident date and coverage.')
      return { 'Uncovered LKR': n(v, 'loss') - n(v, 'covered'), Dispatch: 'Held until clearance' }
    },
    { roles: [...I, ...S] },
  ),
  fleet(
    'M25.05',
    'Maintenance shutdown',
    'Reserve a workshop bay and remove the vehicle from trip planning for the service window.',
    [vehicle, text('bay', 'Service bay'), text('scope', 'Work order references'), ...dated],
    ({ db, active, v }) => {
      distinct(active('M25.05'), v, 'vehicle', true)
      distinct(active('M25.05'), v, 'bay', true)
      distinct(
        active('M24.04').filter(
          (x) => !['Completed', 'Cancelled'].includes(get(db.docs, x.values.delivery).status || ''),
        ),
        v,
        'vehicle',
        true,
      )
      return { Bay: clean(v.bay), Until: clean(v.end) }
    },
  ),
  fleet(
    'M23.03',
    'Bin replenishment',
    'Move an entire depot lot between approved storage bins. Capacity and lot status are rechecked at approval.',
    [batch, link('target', 'Destination bin', 'warehouseBin'), number('count', 'Expected units', 1)],
    ({ db, v }) => {
      const lot = get(db.batches, v.batch),
        dest = get(db.ops, v.target)
      check(
        dest.status === 'Approved' &&
          'purpose' in dest &&
          dest.purpose === 'Storage' &&
          dest.code &&
          dest.code !== lot.bin,
        'Choose a different approved storage bin.',
      )
      check(
        lot.depot === n(v, 'count') &&
          !lot.shop &&
          (!('binPurpose' in lot) || lot.binPurpose !== 'Quarantine') &&
          !lot.qualityHold &&
          !lot.recall,
        'Verify depot quantity or release the hold.',
      )
      const used = db.batches.filter((x) => x.bin === dest.code).reduce((s, x) => s + (x.depot || 0), 0)
      check('capacity' in dest && used + lot.depot <= Number(dest.capacity), 'Insufficient bin capacity.')
      return { From: lot.bin || 'Unassigned', To: dest.code, Units: lot.depot }
    },
    {
      permanent: true,
      apply: ({ db, v }, t) =>
        Object.assign(get(db.batches, v.batch), { bin: t.result.To, binPurpose: 'Storage' }),
    },
  ),
  fleet(
    'M23.04',
    'Pick wave',
    'Reserve one batch for a handover check. The operator verifies the physical bin and quality before picking.',
    [batch, number('qty', 'Units', 1), date('end', 'Pick by'), text('picker', 'Picker ID')],
    ({ db, v, day, active }) => {
      const lot = get(db.batches, v.batch),
        reserved = active('M23.04')
          .filter((x) => x.values.batch === v.batch && clean(x.values.end) >= day)
          .reduce((s, x) => s + n(x.values, 'qty'), 0)
      check(
        lot.bin &&
          clean(v.end) >= day &&
          Number(lot.depot) >= reserved + n(v, 'qty') &&
          (!('binPurpose' in lot) || lot.binPurpose !== 'Quarantine') &&
          !lot.qualityHold &&
          !lot.recall,
        'Check stock, quality and the assigned bin.',
      )
      return { Bin: lot.bin, Remaining: Number(lot.depot) - reserved - n(v, 'qty') }
    },
  ),
  fleet(
    'M23.06',
    'Blind count review',
    'Enter the counted depot quantity. Differences require a separate authorized stock adjustment.',
    [batch, number('observed', 'Observed quantity'), text('counter', 'Counter ID')],
    ({ db, v }) => {
      const lot = get(db.batches, v.batch)
      return {
        Observed: n(v, 'observed'),
        System: Number(lot.depot),
        Variance: n(v, 'observed') - Number(lot.depot),
      }
    },
  ),
  fleet(
    'M29.04',
    'Service parts return',
    'Restore unused workshop parts to stock and calculate customer charges excluding warranty coverage.',
    [link('job', 'Costed job', 'job'), number('unused', 'Unused units'), number('covered', 'Covered amount')],
    ({ db, v, unique }) => {
      unique('job')
      const job = get(db.ops, v.job),
        cost = job.costing
      check(
        cost?.part && cost.qty > 0 && n(v, 'unused') <= cost.qty,
        'Select a job with sufficient issued parts.',
      )
      const credit = Math.round((cost.parts * n(v, 'unused')) / cost.qty)
      check(n(v, 'covered') <= cost.total - credit, 'Coverage exceeds the corrected charge.')
      return { Part: cost.part, Returned: credit, 'Customer charge': cost.total - credit - n(v, 'covered') }
    },
    {
      permanent: true,
      apply: ({ db, v }, t) => {
        const costing = get(db.ops, v.job).costing
        check(costing, 'Costing missing.')
        const part = get(db.ops, costing.part)
        part.qty = Number(part.qty) + n(v, 'unused')
        costing.qty -= n(v, 'unused')
        costing.parts -= Number(t.result.Returned)
        costing.total -= Number(t.result.Returned)
      },
    },
  ),
]
