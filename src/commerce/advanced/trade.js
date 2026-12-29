import { visibleGroup } from '../../tyreProfile.js'
import { catalogue, unknown } from '../../catalogue.js'
import { ensure, get, records, total, choice, required, amount, date, selling } from '../suite/core.js'
import { free } from '../suite/crm.js'
const mismatch = (m, p) => m.id !== p.id && p.active && !exactVariant(m, p)
export const exactVariant = (m, p) =>
  p?.active &&
  ['size', 'brand', 'name', 'rating', 'construction'].every(
    (k) => (m[k] || '').trim().toLowerCase() === (p[k] || '').trim().toLowerCase(),
  )
export function listing(db, model, day) {
  const key = records(db, 'mapping').find((x) => x.model === model.id)?.sku || model.id
  const p = db.products.find((p) => p.id === key)
  const state =
    p && mismatch(model, p)
      ? 'Check specifications'
      : !p
        ? 'Unlinked'
        : !p.active || !visibleGroup(db, p)
          ? 'Hidden'
          : p.verify || !p.size || !p.construction || p.construction === unknown
            ? 'Check specifications'
            : !(p.price > 0)
              ? 'Missing price'
              : free(db, p, day) < 1
                ? 'Out of stock'
                : 'Available'
  return { p, state }
}
const keys = ['make', 'model', 'year', 'variant', 'axle']
export function matches(db, values) {
  return records(db, 'fitment').filter(
    (x) =>
      x.active &&
      +values.year >= x.year &&
      +values.year <= (x.through || x.year) &&
      keys
        .filter((k) => k !== 'year')
        .every((k) => String(x[k]).toLowerCase() === String(values[k]).trim().toLowerCase()),
  )
}
export const remaining = (d, l) =>
  l.qty -
  total(
    (d.trips || []).filter((x) => x.sku === l.id),
    'qty',
  )
// Local demo only. A consumed or failed code cannot authorize the next stop.
export function refreshCode(d) {
  if (d.confirmation !== 'OTP') {
    delete d.code
    return
  }
  const previous = d.code
  const code = 100000 + Math.floor(Math.random() * 900000)
  d.code = String(code) === previous ? String(code === 999999 ? 100000 : code + 1) : String(code)
}
export function trip(d, l, n, u, day, a, fee, paid) {
  const left = remaining(d, l),
    qty = amount(n, 1, left)
  if (d.confirmation === 'OTP') ensure(d.code && a.code === d.code, 'Incorrect delivery code.')
  if (d.confirmation === 'Signature')
    ensure(required(a.signature).length >= 3, 'Enter the recipient signature.')
  ;(d.trips ??= []).push({
    sku: l.id,
    qty,
    serials: (l.issueSlots || l.serials || []).slice(l.qty - left, l.qty - left + qty).filter(Boolean),
    agent: d.agent || u.id,
    operator: u.id,
    day,
    fee,
    paid,
    proof: required(a.note),
    signature: a.signature?.trim(),
    method: d.confirmation || 'Receipt',
  })
}
export const tradeActions = {
  'Map variant': [
    ['Sales', 'Inventory'],
    ({ db, a, add }) => {
      const m = get(catalogue, a.model),
        p = get(db.products, a.sku)
      ensure(exactVariant(m, p), 'Match the active SKU to the pattern, size, construction and rating.')
      return add('mapping', { model: m.id, sku: p.id, reason: required(a.note) }, 'MAP')
    },
  ],
  'Verify fitment': [
    [],
    ({ db, a, day, add }) => {
      const p = get(db.products, a.sku)
      ensure(p.active && !p.verify && p.size, 'Check the tyre specifications.')
      ensure(!matches(db, a).some((x) => x.sku === p.id), 'Already verified.')
      return add(
        'fitment',
        {
          active: true,
          make: required(a.make),
          model: required(a.model),
          year: amount(a.year, 1900, 2100),
          through: amount(a.through || a.year, +a.year, 2100),
          variant: required(a.variant),
          axle: choice(a.axle, ['Front', 'Rear', 'Trailer']),
          sku: p.id,
          size: p.size,
          source: required(a.source),
          verified: date(a.verified, undefined, day),
        },
        'FIT',
      )
    },
  ],
  'Withdraw fitment': [
    [],
    ({ find }) => {
      const r = find('fitment')
      r.active = false
      return r
    },
  ],
  'Issue revision': [
    selling,
    ({ db, a, make, day }) => {
      const q = get(db.docs, a.id)
      ensure(q.type === 'Quote' && q.status === 'Open', 'Only open quotes can be revised.')
      get(q.lines, a.sku)
      const lines = q.lines.map((l) => ({
        id: l.id,
        qty: l.id === a.sku ? amount(a.qty, 1, 999) : l.qty,
        price: l.id === a.sku ? amount(a.price) : l.price,
      }))
      const d = make('Quote', { lines, party: q.party, expiry: date(a.expiry, day), note: required(a.note) })
      q.status = 'Superseded'
      q.nextVersion = d.id
      d.version = (q.version || 1) + 1
      d.previous = q.id
      if (q.reservedUntil >= day) d.reservedUntil = q.reservedUntil < d.expiry ? q.reservedUntil : d.expiry
      return d
    },
  ],
  'Accept quotation': [
    ['Customer'],
    ({ db, u, a, day }) => {
      const q = get(db.docs, a.id)
      ensure(
        u.id === q.party &&
          q.type === 'Quote' &&
          q.expiry >= day &&
          q.status === 'Open' &&
          !q.signoff &&
          q.total === a.total,
        'Quote changed or unavailable.',
      )
      q.signoff = {
        user: u.id,
        day,
        time: new Date().toISOString(),
        reservedUntil: q.reservedUntil,
        version: q.version || 1,
        total: q.total,
      }
      return q
    },
  ],
  'Set handover': [
    selling,
    ({ db, a }) => {
      const d = get(db.docs, a.id)
      ensure(
        d.delivery === 'Delivery' &&
          ['Ready', 'Confirmed', 'Placed'].includes(d.status) &&
          d.route !== 'On road',
        'Choose a delivery before dispatch.',
      )
      d.confirmation = choice(a.method, ['Signature', 'OTP'])
      refreshCode(d)
      return d
    },
  ],
  'Plan retry': [
    selling,
    ({ db, a, execute, day }) => {
      const d = get(db.docs, a.id)
      ensure(d.route === 'Failed', 'Record a failed attempt first.')
      const time = required(a.time)
      ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      const retry = { agent: a.agent, day: date(a.day, day), time, reason: d.failure }
      execute({ type: 'assign', id: d.id, agent: a.agent, area: d.area })
      ;(d.retries ??= []).push(retry)
      return d
    },
  ],
}
