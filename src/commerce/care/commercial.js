import { records, get, amount, days, date, ensure, required, supply, total } from '../suite/core.js'
import { dotDate } from '../suite/stock.js'
import { batchBlocked, belongs } from '../../tyreProfile.js'
import { addDays } from '../orders.js'
export const activeRules = (db, day) =>
  records(db, 'ageOffer').filter((r) => !r.disabled && r.start <= day && r.end >= day)
export function offerPrice(db, p, day, rules = activeRules(db, day)) {
  const rule = rules.find((r) => r.sku === p.id)
  if (!rule || !p.active || p.verify || p.price < 1) return null
  const lots = db.batches.filter((b) => b.sku === p.id && b.shop + b.depot > 0 && !batchBlocked(b))
  if (!lots.length || lots.some((b) => !b.dot)) return null
  let age
  try {
    age = Math.min(...lots.map((b) => Math.floor(days(dotDate(b.dot), day) / 7)))
  } catch {
    return null
  }
  if (age < rule.weeks) return null
  const price = Math.max(Math.round((p.price * (100 - rule.rate)) / 100), ...lots.map((b) => b.cost), 1)
  return price < p.price ? { rule: rule.id, price, age, list: p.price, end: rule.end } : null
}
export function vendorReport(db) {
  const ratings = records(db, 'supplierGrade')
  return db.suppliers
    .map((s) => {
      const lots = db.batches.filter((b) => b.supplier === s.id)
      const audited = lots
        .map((b) => ratings.find((r) => r.batch === b.id && r.supplier === s.id))
        .filter(Boolean)
      return {
        name: s.name,
        count: lots.length,
        sampled: audited.length,
        held: lots.filter(batchBlocked).length,
        grade: audited.length
          ? Math.round(total(audited, (x) => x.quality + x.delivery + x.documents) / (audited.length * 3))
          : null,
      }
    })
    .filter((r) => r.count)
    .sort((a, b) => (b.grade ?? -1) - (a.grade ?? -1))
}
// Blend net trailing sales with the comparable calendar period only when history exists.
export function forecast(db, day, base, horizon, season, group, factor) {
  const prior = addDays(day, -365),
    through = addDays(prior, horizon - 1)
  const history = db.docs.filter(
    (x) => x.type === 'Sale' && x.status === 'Completed' && (x.completed || x.date) <= through,
  )
  const covered = history.some((x) => (x.completed || x.date) <= prior)
  return base
    .flatMap((r) => {
      const p = get(db.products, r.id)
      if (!belongs(db, p, group) || (season && (p.season || 'Unspecified') !== season)) return []
      const year = covered
        ? total(
            history.filter((x) => (x.completed || x.date) >= prior),
            (d) => {
              const returns = total(
                db.returns.filter((x) => x.doc === d.id && x.sku === p.id && x.status === 'Approved'),
                'qty',
              )
              return Math.max(
                0,
                total(
                  d.lines.filter((l) => l.id === p.id),
                  'qty',
                ) - returns,
              )
            },
          )
        : null
      const estimate = Math.ceil(
        ((year === null ? (r.sold * horizon) / 90 : ((r.sold * horizon) / 90 + year) / 2) * factor) / 100,
      )
      return [
        {
          ...r,
          season: p.season || 'Unspecified',
          year,
          estimate,
          order: Math.max(0, estimate + p.min - r.stock - r.onOrder),
        },
      ]
    })
    .sort((a, b) => b.order - a.order || b.estimate - a.estimate)
}
export const commercialActions = {
  'Schedule age offer': [
    [],
    ({ a, day, db, rows, add }) => {
      const p = get(db.products, a.sku)
      ensure(!p.verify && p.active && p.price > 0, 'Select an active, priced tyre.')
      const start = date(a.start, day),
        end = date(a.end, start)
      ensure(
        !rows('ageOffer').some((x) => x.sku === a.sku && !x.disabled && x.start <= end && x.end >= start),
        'This SKU already has an offer during that period.',
      )
      return add(
        'ageOffer',
        {
          sku: p.id,
          start,
          end,
          weeks: amount(a.weeks, 1, 1500),
          rate: amount(a.rate, 1, 90),
          note: required(a.note),
        },
        'AGE',
      )
    },
  ],
  'End age offer': [
    [],
    ({ find, a, day }) => {
      const x = find('ageOffer')
      ensure(!x.disabled)
      x.disabled = day
      x.reason = required(a.note)
      return x
    },
  ],
  'Score supplier batch': [
    supply,
    ({ db, a, add }) => {
      const b = get(db.batches, a.batch)
      const supplier = get(db.suppliers, b.supplier)
      ensure(a.supplier === supplier.id, 'Supplier has changed. Reload the batch.')
      return add(
        'supplierGrade',
        {
          supplier: supplier.id,
          batch: b.id,
          quality: amount(a.quality, 0, 100),
          delivery: amount(a.delivery, 0, 100),
          documents: amount(a.documents, 0, 100),
          note: required(a.note),
        },
        'GRADE',
      )
    },
  ],
}
