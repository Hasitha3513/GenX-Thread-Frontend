import { strictPurchase, purchaseLiability } from '../../domain/rules/purchaseMatching.js'
import { batchBlocked } from '../../tyreProfile.js'
import {
  amount,
  get,
  ensure,
  required,
  choice,
  total,
  date,
  days,
  records,
  selling,
  finance,
  supply,
} from '../suite/core.js'
import { mounted } from '../suite/garage.js'
import { dotDate, photo } from '../suite/stock.js'
import { free } from '../suite/crm.js'
import { received } from '../suite/counter.js'
import { bill } from '../billing.js'
import { costOf } from '../batches.js'

export const layouts = {
  Bike: [1, 1],
  'Three-wheeler': [1, 2],
  'Staggered car': [2, 2],
  Tractor: [2, 2],
  Loader: [2, 2],
  'Dump truck': [2, 4, 4],
  Trailer: [4, 4, 4],
}
export function wearTrend(db, r) {
  const prev = records(db, 'inspection').find((x) => x.fit === r.fit && x.meter < r.meter)
  if (!prev) return 'Baseline only'
  const wear = (prev.depth - r.depth) / (r.meter - prev.meter)
  return wear > 0
    ? (wear * 100).toFixed(2) +
        ' mm / 100 ' +
        r.measure +
        ' · ' +
        Math.max(0, Math.floor((r.depth - r.limit) / wear)) +
        ' ' +
        r.measure +
        ' to review'
    : 'No measurable wear'
}
export function age(unit, day) {
  if (!unit?.dot) return null
  return Math.floor(days(dotDate(unit.dot), day) / 7)
}
export function freight(db, area, lines, lift = false) {
  const policy = records(db, 'zone').find((x) => x.area === area),
    load = total(lines, 'qty')
  if (!policy) return { fee: db.settings.fee, runs: 1, load }
  const runs = Math.ceil(load / policy.capacity)
  return {
    fee: runs * (policy.base + (lift ? policy.lift : 0)) + load * policy.rate,
    runs,
    capacity: policy.capacity,
    load,
    zone: policy.id,
  }
}
export function packList(db, d, day) {
  const limit = records(db, 'ageRule').find((x) => x.party === d.party)?.weeks
  return d.lines.flatMap((l) => {
    const units = (l.serials || []).map((serial) =>
      records(db, 'unit').find((x) => x.serial === serial && x.invoice === d.id),
    )
    let index = 0,
      cursor = 0
    return (l.parts || []).flatMap((p) =>
      Array.from({ length: p.qty }, () => {
        const lot = get(db.batches, p.batch),
          u = units[index]?.batch === lot.id ? units[index++] : null,
          weeks = age(u, day)
        const key = l.id + '/' + lot.id + '/' + cursor++
        return {
          sku: l.id,
          lot: lot.id,
          bin: lot.bin || '',
          key,
          serial: u?.serial || '',
          weeks,
          limit,
          problem: lot.binPurpose === 'Quarantine' ? 'Quarantine bin' : lot.qualityHold
            ? 'Quality hold'
            : lot.recall
              ? 'Recall'
              : limit != null && (weeks == null || weeks > limit)
                ? 'DOT review'
                : !lot.bin
                  ? 'Assign bin'
                  : '',
          packed: d.packs?.find((x) => x.key === key && x.serial === (u?.serial || '') && x.bin === lot.bin),
        }
      }),
    )
  })
}
export function checkPack(db, d, day) {
  const units = packList(db, d, day)
  if (d.packs || units.some((x) => x.limit != null || x.bin)) {
    ensure(
      units.length === total(d.lines, 'qty') && units.every((x) => x.packed && !x.problem),
      'Check DOT rules, scan each bin and complete packing before dispatch.',
    )
  }
}
export function landedVariance(db, r) {
  const po = get(db.docs, r.po),
    qty = total(po.lines, 'qty')
  const sold = total(
    db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed'),
    (d) =>
      total(d.lines, (l) =>
        total(
          (l.parts || []).filter((p) => db.batches.find((b) => b.id === p.batch)?.ref === r.po),
          'qty',
        ),
      ),
  )
  const left = total(
    db.batches.filter((b) => b.ref === r.po),
    (b) => b.shop + b.depot,
  )
  const delta = r.actual == null ? 0 : r.actual - r.estimate
  return {
    sold,
    left,
    delta,
    soldShare: Math.round((delta * sold) / qty),
    leftShare: Math.round((delta * left) / qty),
  }
}
export const fleetActions = {
  'Verify axle plan': [
    selling,
    ({ find, a, rows, u }) => {
      const v = find('vehicle')
      ensure(!rows('fit').some((x) => x.vehicle === v.id && !x.removed), 'Remove fitted tyres first.')
      const template = choice(a.template, Object.keys(layouts)),
        sizes = required(a.sizes).split(',').map(required)
      ensure(sizes.length === layouts[template].length, 'Enter exactly one verified size per axle.')
      const slots = layouts[template].map((n, i) =>
        (n === 1 ? ['C'] : n === 2 ? ['L', 'R'] : ['LO', 'LI', 'RI', 'RO']).map((p) => i + 1 + p),
      )
      return Object.assign(v, {
        template,
        slots,
        axles: sizes.length,
        spare: false,
        dual: layouts[template].includes(4),
        size: sizes[0],
        sizes,
        source: required(a.source),
        verifiedBy: u.id,
      })
    },
  ],
  'Site survey': [
    selling,
    ({ find, a, add, db }) => {
      const unit = find('unit'),
        fit = mounted(db, unit.id)
      ensure(fit && unit.status === 'Issued', 'Choose a fitted tyre.')
      const v = find('vehicle', fit.vehicle),
        meter = amount(a.meter, v.meter)
      const readings = required(a.readings)
        .split(',')
        .map((x) => Number(required(x)))
      ensure(
        readings.length >= 3 &&
          readings.length <= 10 &&
          readings.every((x) => x >= 0 && x <= 200) &&
          a.limit !== '' &&
          +a.limit >= 0 &&
          +a.limit <= 200,
        'Enter 3 to 10 readings in mm and a review threshold.',
      )
      v.meter = meter
      return add(
        'inspection',
        {
          unit: unit.id,
          fit: fit.id,
          position: fit.position,
          site: required(a.site),
          meter,
          measure: v.measure,
          readings,
          depth: Math.min(...readings),
          limit: +a.limit,
          pressure: amount(a.pressure, 0, 1000),
          condition: choice(a.condition, ['Monitor', 'Service', 'Replace']),
          note: required(a.note),
          photo: photo(a.photo),
          second: photo(a.second),
        },
        'SITE',
      )
    },
  ],
  'Send casing': [
    selling,
    ({ find, db, a, add, rows }) => {
      const x = find('unit')
      ensure(
        x.status === 'Issued' &&
          !mounted(db, x.id) &&
          !batchBlocked(get(db.batches, x.batch)) &&
          get(db.docs, x.invoice).status === 'Completed',
        'Remove a delivered, unrestricted tyre first.',
      )
      x.status = 'Retreading'
      return add(
        'casing',
        {
          unit: x.id,
          serial: x.serial,
          vendor: required(a.vendor),
          cycle: 1 + rows('casing').filter((r) => r.unit === x.id).length,
          status: 'Sent',
        },
        'CASE',
      )
    },
  ],
  'Receive casing': [
    selling,
    ({ a, find, add, day }) => {
      const r = find('casing'),
        x = find('unit', r.unit)
      ensure(r.status === 'Sent' && x.status === 'Retreading')
      const status = choice(a.status, ['Returned', 'Scrapped']),
        cost = amount(a.cost, 0),
        note = required(a.note)
      x.status = status === 'Scrapped' ? 'Scrapped' : 'Issued'
      add(
        'service',
        { unit: x.id, service: 'Retread', cost, note: r.id + ' · ' + status + ' · ' + note },
        'WORK',
      )
      return Object.assign(r, { status, cost, note, returned: day })
    },
  ],
  'Reserve call-out': [
    selling,
    ({ a, find, db, day, rows, execute }) => {
      const j = find('job'),
        p = get(db.products, a.sku),
        van = required(a.van).toUpperCase()
      ensure(j.mode === 'Mobile' && j.status === 'Booked' && j.visit >= day)
      const qty = amount(a.qty, 1, free(db, p, day))
      execute({
        type: 'operation',
        op: 'Assign technician',
        ...Object.fromEntries(
          ['id', 'slot', 'technician', 'duration', 'travelMinutes'].map((k) => [k, a[k]]),
        ),
      })
      const start = (x) => Number(x.slot.slice(0, 2)) * 60 + Number(x.slot.slice(3))
      ensure(
        !rows('job').some(
          (x) =>
            x.visit === j.visit &&
            x.status === 'Assigned' &&
            x.call?.van === van &&
            start(x) < start(j) + j.duration &&
            start(j) < start(x) + x.duration,
        ),
        'Van already assigned.',
      )
      j.call = {
        van,
        sku: p.id,
        qty,
        response: amount(a.response),
        window: required(a.window),
        travel: amount(a.travel, 0),
      }
      return j
    },
  ],
  'Reschedule call-out': [
    selling,
    ({ a, find, day, add }) => {
      const j = find('job')
      ensure(j.call && j.status === 'Assigned' && !j.costing)
      add('releasedCall', { job: j.id, visit: j.visit, ...j.call, note: required(a.note) })
      return Object.assign(j, {
        visit: date(a.visit, day),
        call: null,
        status: 'Booked',
        slot: '',
        technician: '',
      })
    },
  ],
  'Set DOT contract': [
    selling,
    ({ a, db, add }) =>
      add(
        'ageRule',
        { party: get(db.customers, a.party).id, weeks: amount(a.weeks, 1, 1000), note: required(a.note) },
        'DOT',
      ),
  ],
  'Pack unit': [
    supply,
    ({ a, db, u, day }) => {
      const d = get(db.docs, a.id)
      ensure(d.delivery === 'Delivery' && ['Confirmed', 'Ready'].includes(d.status) && d.route !== 'On road')
      const p = packList(db, d, day).find((x) => x.key === a.key)
      ensure(
        p &&
          !p.problem &&
          !p.packed &&
          p.bin === required(a.bin).toUpperCase() &&
          p.serial === (a.serial || '').trim().toUpperCase() &&
          a.check === 'Checked',
        'Check bin, serial, recall, DOT age and packaging.',
      )
      ;(d.packs ??= []).push({ key: p.key, serial: p.serial, bin: p.bin, picker: u.id, day })
      return d
    },
  ],
  'Delivery zone': [
    [],
    ({ a, add }) =>
      add(
        'zone',
        {
          area: required(a.area),
          capacity: amount(a.capacity),
          base: amount(a.base, 0),
          rate: amount(a.rate, 0),
          lift: amount(a.lift, 0),
        },
        'ZONE',
      ),
  ],
  'Ship import': [
    supply,
    ({ a, db, rows, add, day }) => {
      const d = get(db.docs, a.po)
      ensure(d.type === 'Purchase' && d.status === 'Ordered' && !rows('shipment').some((x) => x.po === d.id))
      const foreign = amount(a.foreign),
        fx = exchangeRate(a.fx),
        clearing = amount(a.clearing, 0)
      return add(
        'shipment',
        {
          po: d.id,
          container: required(a.container),
          eta: date(a.eta, day),
          deposit: amount(a.deposit, 0, d.total),
          foreign,
          fx,
          clearing,
          estimate: amount(Math.round(foreign * fx) + clearing),
          status: 'At sea',
        },
        'SHIP',
      )
    },
  ],
  'Update shipment': [
    ['Accounts', 'Inventory'],
    ({ a, find, day, u }) => {
      const r = find('shipment')
      ensure(r.status !== 'Final')
      if (a.status === 'Final') {
        ensure(u.role !== 'Inventory', 'Accounts must confirm the invoice.')
        r.actual = amount(Math.round(r.foreign * exchangeRate(a.fx)) + amount(a.clearing, 0))
        r.invoice = required(a.invoice)
        r.finalFX = +a.fx
        r.actualClearing = +a.clearing
      }
      return Object.assign(r, {
        status: choice(a.status, ['At sea', 'At port', 'Clearing', 'Released', 'Final']),
        eta: date(a.eta),
        updated: day,
      })
    },
  ],
  'Authorise supplier return': [
    finance,
    ({ db, a, add }) => {
      const lot = get(db.batches, a.batch),
        d = get(received(db), lot.ref),
        line = get(d.lines, lot.sku)
      ensure(!strictPurchase(d) || d.matchedTotal === d.total, 'Complete strict invoice matching before authorising a supplier credit.')
      const place = choice(a.place, ['depot', 'shop']),
        qty = amount(a.qty, 1, lot[place])
      return add(
        'rma',
        {
          ref: d.id,
          batch: lot.id,
          party: d.party,
          qty,
          place,
          base: line.price * qty,
          authority: required(a.authority),
          note: required(a.note),
          status: 'Authorised',
        },
        'RMA',
      )
    },
  ],
  'Dispatch supplier return': [
    supply,
    ({ db, find, day, move }) => {
      const r = find('rma'),
        lot = get(db.batches, r.batch)
      ensure(r.status === 'Authorised' && lot[r.place] >= r.qty)
      move(get(db.products, lot.sku), -r.qty, 'Supplier return', r.id, r.place, { batchId: lot.id })
      return Object.assign(r, { status: 'Dispatched', sent: day })
    },
  ],
  'Supplier credit note': [
    finance,
    ({ db, a, find, rows, day, u }) => {
      const r = find('rma'),
        d = get(db.docs, r.ref),
        credit = required(a.credit)
      ensure(
        r.status === 'Dispatched' && !rows('rma').some((x) => x.party === r.party && x.credit === credit),
        'Check dispatch and credit reference.',
      )
      const tax = amount(
        a.tax,
        0,
        (d.bill?.tax || 0) -
          total(
            rows('rma').filter((x) => x.ref === r.ref),
            'tax',
          ),
      )
      return Object.assign(r, {
        status: 'Credited',
        credit,
        tax,
        value: r.base + tax,
        approved: u.id,
        credited: day,
      })
    },
  ],
  'Recover supplier credit': [
    finance,
    ({ db, a, find, day, cash, add }) => {
      const r = find('rma')
      ensure(r.status === 'Credited')
      if (a.mode === 'Cash') cash(r.value, 'Supplier recovery', r.id, 'Cash', r.credit)
      else {
        const d = get(received(db), a.target)
        const reserved = strictPurchase(d) ? total(records(db,'supplierPayment').filter(p => p.document === d.id && ['Pending','Approved'].includes(p.status)), 'amount') : 0
        ensure(
          a.mode === 'Offset' && d.party === r.party && purchaseLiability(d) - d.paid - reserved >= r.value,
          'Choose an open bill with sufficient balance for the same supplier.',
        )
        d.paid += r.value
        d.returnCredit = (d.returnCredit || 0) + r.value
        add('creditOffset', { ref: d.id, amount: r.value, source: r.id })
        r.target = d.id
      }
      return Object.assign(r, { status: a.mode, recovered: day })
    },
  ],
  'Close refused balance': [
    [],
    ({ db, a, move, day, add, rows }) => {
      const d = get(db.docs, a.id)
      ensure(
        d.status === 'Ready' &&
          d.trips?.length &&
          !d.paid &&
          d.method === 'Pay on delivery' &&
          !d.bill.discount &&
          !d.source &&
          !db.cheques.some((c) => c.doc === d.id),
        'Only unpaid standard part-delivered COD orders can be shortened.',
      )
      const audit = add(
        'refusal',
        {
          ref: d.id,
          note: required(a.note),
          lines: structuredClone(d.lines),
          total: d.total,
          bill: d.bill,
          serials: [],
        },
        'REF',
      )
      for (const l of d.lines) {
        const trips = d.trips.filter((t) => t.sku === l.id),
          sent = total(trips, 'qty'),
          serials = trips.flatMap((t) => t.serials)
        let n = sent
        l.parts = l.parts.flatMap((p) => {
          const qty = Math.min(n, p.qty)
          n -= qty
          if (p.qty > qty)
            move(get(db.products, l.id), p.qty - qty, 'Refused delivery', d.id, p.place, {
              restore: [{ ...p, qty: p.qty - qty }],
            })
          return qty ? [{ ...p, qty }] : []
        })
        for (const serial of l.serials || [])
          if (!serials.includes(serial)) {
            const unit = rows('unit').find((x) => x.serial === serial && x.invoice === d.id)
            ensure(
              unit?.status === 'Issued' &&
                l.parts.filter((p) => p.batch === unit.batch).reduce((n, p) => n + p.qty, 0) >=
                  serials.filter((s) => rows('unit').find((x) => x.serial === s)?.batch === unit.batch)
                    .length,
              'Verify returned serials.',
            )
            Object.assign(unit, { status: 'In stock', invoice: null, party: null, sold: null, until: null })
            audit.serials.push(serial)
          }
        l.qty = sent
        l.serials = serials
        if (l.issueSlots) l.issueSlots = l.issueSlots.slice(0, sent)
        l.issueCost = costOf(l.parts)
        l.issued = {
          shop: total(
            l.parts.filter((p) => p.place === 'shop'),
            'qty',
          ),
          depot: total(
            l.parts.filter((p) => p.place === 'depot'),
            'qty',
          ),
        }
      }
      ensure(
        audit.serials.sort().join(',') ===
          (a.serials || '')
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .sort()
            .join(','),
        'Scan all refused serials.',
      )
      d.lines = d.lines.filter((l) => l.qty)
      d.bill = bill(d.lines, d.bill.charges)
      d.total = d.bill.grand + d.fee
      d.status = 'Completed'
      d.completed = day
      d.route = 'Delivered'
      d.pendingCollection = d.total
      d.proof = audit.note
      delete d.code
      return audit
    },
  ],
}
function exchangeRate(v) {
  ensure(Number.isFinite(+v) && +v > 0 && +v <= 1e6, 'Enter a positive exchange rate.')
  return +v
}
