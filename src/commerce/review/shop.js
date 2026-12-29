import { catalogue, unknown } from '../../catalogue.js'
import { amount, choice, date, ensure, get, records, required, selling, total } from '../suite/core.js'
import { photo } from '../suite/stock.js'
import { bill, effectiveTaxes } from '../billing.js'
import { freight } from './fleet.js'
import { wallet } from '../rewards.js'
import { priceFor } from '../suite/crm.js'
export function previewRows(db, raw) {
  const seen = new Set()
  const rows = required(raw)
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((line) => {
      const [id, construction, price, cost, qty, code, size, rating, ...extra] = line
        .split(',')
        .map((v) => v.trim())
      const p = get(catalogue, id),
        existing = db.products.find((q) => q.id === id)
      ensure(
        !extra.length && !seen.has(id) && (!existing || existing.verify),
        'Duplicate or already published variant · ' + id,
      )
      seen.add(id)
      const verified = choice(construction, ['Bias', 'Radial', 'Solid'])
      ensure(
        !p.reference || p.construction === unknown || verified === p.construction,
        'Check construction against source.',
      )
      const row = {
        ...p,
        price: amount(price),
        cost: amount(cost),
        construction: verified,
        active: true,
        verify: false,
        shop: 0,
        depot: 0,
        min: 2,
      }
      if (!p.reference) {
        row.size = required(size)
        row.rating = required(rating)
        row.option = row.size + ' · ' + row.rating
      }
      ensure(row.size && row.size !== unknown, 'Check sidewall size.')
      return { row, code: required(code), qty: amount(qty, 1, 9999) }
    })
  ensure(rows.length <= 150 && rows.length, 'Use up to 150 valid rows.')
  return rows
}
export const pickupTimes = ['09:00', '11:00', '14:00', '16:00']
export function checkPickup(db, a, day, id) {
  if (!a.pickupDay && !a.pickupTime) return {}
  const pickupDay = date(a.pickupDay, day),
    pickupTime = choice(a.pickupTime, pickupTimes)
  ensure(
    db.docs.filter(
      (d) =>
        d.id !== id &&
        d.pickupDay === pickupDay &&
        d.pickupTime === pickupTime &&
        !['Completed', 'Cancelled'].includes(d.status),
    ).length < 3,
    'Pickup slot full. Select another time.',
  )
  return { pickupDay, pickupTime }
}
export function canChange(d) {
  return d.online && d.status === 'Placed' && !d.trips?.length && d.route !== 'On road'
}
export const shopActions = {
  'Publish verified stock': [
    [],
    ({ db, a, add, move, day, u }) => {
      const rows = previewRows(db, a.lines),
        source = required(a.source)
      ensure(a.confirmed === 'yes', 'Confirm each specification and stock count.')
      for (const { row, qty, code } of rows) {
        const p = db.products.find((x) => x.id === row.id) || row
        if (p !== row) {
          ensure(!p.shop && !p.depot, 'Resolve existing stock first.')
          Object.assign(p, row)
        } else db.products.push(row)
        p.verifiedBy = u.id
        p.verifiedOn = day
        p.verification = source
        move(p, qty, 'Opening stock', p.id, 'depot', { cost: p.cost, code })
      }
      return add('publication', { source, skus: rows.map((x) => x.row.id) }, 'PUB')
    },
  ],
  'Request fitment': [
    ['Customer'],
    ({ a, u, day, add }) => {
      ensure(a.consent === 'yes', 'Confirm callback consent.')
      return add(
        'lead',
        {
          party: u.id,
          source: 'Tyre finder',
          value: 0,
          note: required(a.note),
          callback: required(a.callback),
          photo: photo(a.photo),
          due: date(a.due, day),
          stage: 'New',
          trail: [],
        },
        'LEAD',
      )
    },
  ],
  'Quote enquiry': [
    selling,
    ({ find, execute, a, day, db }) => {
      const x = find('lead')
      ensure(!x.quote, 'Already quoted.')
      const p = get(db.products, a.sku)
      x.quote = execute({
        type: 'Quote',
        party: x.party,
        lines: [{ id: p.id, qty: amount(a.qty), price: p.price }],
        expiry: date(a.expiry, day),
        note: x.id,
      })
      x.stage = 'Quoted'
      return x
    },
  ],
  'Buyer limit': [
    [],
    ({ find, a }) => {
      const r = find('company')
      ensure(r.buyers.includes(a.buyer))
      ;(r.limits ??= {})[a.buyer] = amount(a.limit, 0)
      return r
    },
  ],
  'Request change': [
    ['Customer'],
    ({ db, rows, a, u, add, day }) => {
      const d = get(db.docs, a.id)
      ensure(
        d.party === u.id &&
          canChange(d) &&
          !rows('change').some((x) => x.doc === d.id && ['Requested', 'Offered'].includes(x.status)),
        'Choose an eligible outstanding order.',
      )
      const location =
        d.delivery === 'Pickup' ? checkPickup(db, a, day, d.id) : { address: required(a.address) }
      const item = get(d.lines, a.line),
        p = get(db.products, a.sku),
        qty = amount(a.qty, 1, 999)
      const replace = p.id !== item.id || qty !== item.qty
      ensure(
        !replace ||
          (!d.paid &&
            !d.source &&
            !d.redeemed &&
            !d.dueDate &&
            d.originalMethod?.startsWith('Pay on') &&
            !d.lines.some((l) => l !== item && l.id === p.id)),
        'Only unpaid standard cash orders can change items.',
      )
      const lines = d.lines.map((l) =>
        l === item
          ? { id: p.id, qty, price: priceFor(db, p, d.party, day) }
          : { id: l.id, qty: l.qty, price: l.price },
      )
      return add(
        'change',
        {
          party: u.id,
          doc: d.id,
          location,
          lines,
          replace,
          before: d.total,
          after: replace
            ? bill(lines, effectiveTaxes(db, day)).grand +
              (d.delivery === 'Delivery' && !wallet(db, d.party, day).free
                ? freight(db, d.area, lines, d.plan?.lift).fee
                : 0)
            : d.total,
          note: required(a.note),
          status: 'Requested',
        },
        'MOD',
      )
    },
  ],
  'Review order change': [
    selling,
    ({ find, db, a, u }) => {
      const r = find('change')
      ensure(r.status === 'Requested' && canChange(get(db.docs, r.doc)))
      r.status = choice(a.decision, ['Offered', 'Rejected'])
      r.reviewer = u.id
      r.response = required(a.note)
      return r
    },
  ],
  'Decide change': [
    ['Customer'],
    ({ find, db, a, u, execute, day }) => {
      const r = find('change'),
        d = get(db.docs, r.doc)
      ensure(
        r.party === u.id && r.status === 'Offered' && canChange(d) && d.total === r.before,
        'Order changed.',
      )
      if (a.decision === 'Decline') {
        r.status = 'Declined'
        return r
      }
      ensure(a.decision === 'Accept')
      if (d.delivery === 'Pickup') checkPickup(db, r.location, day, d.id)
      r.status = 'Accepted'
      if (!r.replace) {
        Object.assign(d, r.location)
        return d
      }
      ensure(!d.paid, 'Order payment changed.')
      execute({ type: 'cancelOrder', id: d.id })
      r.next = execute({
        type: 'checkout',
        name: d.name,
        phone: d.phone,
        delivery: d.delivery,
        area: d.area,
        window: d.plan?.window,
        lift: d.plan?.lift ? 'Yes' : 'No',
        method: d.originalMethod,
        ...r.location,
        lines: r.lines,
        expectedTotal: r.after,
        note: 'Replaces ' + d.id,
      })
      return get(db.docs, r.next)
    },
  ],
}
