import { ensure, required, get, date, amount, choice, records } from '../suite/core.js'
export const manufacturerDocs = (db, sku) =>
  records(db, 'tyreDocument').filter((r) => r.sku === sku && !r.withdrawn)
export const latestSpin = (db, sku) => records(db, 'photoSpin').find((x) => x.sku === sku && x.active)
export const grades = ['A', 'B', 'C', 'D', 'E']
export const resourceActions = {
  'Publish tyre document': [
    [],
    ({ a, db, day, add }) => {
      const sku = get(db.products, a.sku).id
      const link = new URL(required(a.link))
      ensure(
        link.protocol === 'https:' && !link.username && !link.password,
        'Use a public HTTPS manufacturer URL.',
      )
      const kind = choice(a.docType, ['Specification', 'Tyre label', 'Warranty', 'Fitment guide'])
      const rating =
        kind === 'Tyre label'
          ? {
              grip: choice(a.grip, grades),
              efficiency: choice(a.efficiency, grades),
              noise: amount(a.noise, 1, 200),
            }
          : {}
      return add(
        'tyreDocument',
        {
          sku,
          title: required(a.title),
          link: link.href,
          docType: kind,
          verified: date(a.verified, undefined, day),
          ...rating,
        },
        'SPEC',
      )
    },
  ],
  'Withdraw document': [
    [],
    ({ find, day }) => {
      const d = find('tyreDocument')
      ensure(!d.withdrawn)
      d.withdrawn = day
      return d
    },
  ],
  'Publish turntable': [
    [],
    ({ db, a, rows, add }) => {
      const sku = get(db.products, a.sku).id
      ensure(/^[a-z0-9-]{24,60}$/i.test(a.key) && !rows('photoSpin').some((x) => x.key === a.key))
      const prev = latestSpin(db, sku)
      if (prev) prev.active = false
      return add('photoSpin', { sku, key: a.key, count: amount(a.count, 4, 120), active: true }, 'SPIN')
    },
  ],
  'Remove turntable': [
    [],
    ({ find }) => {
      const x = find('photoSpin')
      ensure(x.active)
      x.active = false
      return x
    },
  ],
}
