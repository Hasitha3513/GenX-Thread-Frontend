import { offerPrice } from '../care/commercial.js'
import { batchBlocked, visibleGroup } from '../../tyreProfile.js'
import { amount, total, records, get, required, ensure, date, choice, selling, review } from './core.js'
import { addDays } from '../orders.js'
export const leadStages = ['New', 'Contacted', 'Quoted', 'Won', 'Lost']
const publicDesk = ['Sales', 'Customer']
export const partyName = (db, id) => db.customers.find((x) => x.id === id)?.name || id
export const companyFor = (db, id) =>
  records(db, 'company').find((x) => x.party === id || x.buyers.includes(id))
export function priceFor(db, p, party, day, company = false) {
  const owner = company ? companyFor(db, party)?.party || party : party
  const contract = records(db, 'contract').find(
    (c) => c.party === owner && c.sku === p.id && c.until >= day && c.status === 'Active',
  )
  const dealer = records(db, 'dealer').find((c) => c.party === owner && c.status === 'Active')
  return Math.min(
    p.price,
    offerPrice(db, p, day)?.price ?? p.price,
    contract?.price ?? p.price,
    Math.max(1, Math.round((p.price * (100 - (dealer?.rate || 0))) / 100)),
  )
}
export function reserved(db, sku, day) {
  return total(
    db.docs.filter(
      (d) => d.type === 'Quote' && d.status === 'Open' && d.reservedUntil >= day && d.expiry >= day,
    ),
    (d) => d.lines.find((l) => l.id === sku)?.qty || 0,
  )
}
export const waitingHold = (db, sku, day, except) =>
  total(
    records(db, 'backorder').filter(
      (x) => x.sku === sku && x.status === 'Ready' && x.until >= day && x.party !== except,
    ),
    'qty',
  )
export const free = (db, p, day, except) =>
  p.shop +
  p.depot -
  reserved(db, p.id, day) -
  total(
    records(db, 'job').filter((j) => j.status === 'Assigned' && j.call?.sku === p.id),
    (j) => j.call.qty,
  ) -
  waitingHold(db, p.id, day, except) -
  total(
    db.batches.filter((b) => b.sku === p.id && batchBlocked(b)),
    (b) => b.shop + b.depot,
  )
export function storeData(db, id, day) {
  return {
    ...db,
    products: db.products.map((p) => ({
      ...p,
      active: p.active && visibleGroup(db, p),
      price: priceFor(db, p, id, day),
      ageOffer: offerPrice(db, p, day),
      shop: Math.max(0, free(db, p, day, id)),
      depot: 0,
    })),
  }
}
export function recallDeficits(db, day) {
  const deficit = new Map()
  for (const lot of db.batches || []) {
    if (!batchBlocked(lot) || deficit.has(lot.sku)) continue
    const balance = free(db, get(db.products, lot.sku), day)
    if (balance < 0) deficit.set(lot.sku, balance)
  }
  return deficit
}
export function syncCRM(db, day, deficit = new Map()) {
  for (const j of records(db, 'job'))
    if (j.call && j.status === 'Assigned')
      ensure(
        free(db, get(db.products, j.call.sku), day) >= (deficit.get(j.call.sku) ?? 0),
        'Stock reserved for mobile call-out.',
      )
  for (const d of db.docs)
    if (d.type === 'Quote' && d.status === 'Open' && d.reservedUntil >= day)
      for (const l of d.lines)
        ensure(
          free(db, get(db.products, l.id), day) >= (deficit.get(l.id) ?? 0),
          'Stock reserved for a quotation. Release it or reduce the quantity.',
        )
  for (const x of records(db, 'backorder').reverse()) {
    if (['Closed', 'Cancelled', 'Expired'].includes(x.status)) continue
    const p = get(db.products, x.sku)
    if (x.status === 'Ready' && x.until && x.until < day) {
      x.status = 'Expired'
      continue
    }
    if (x.status === 'Ready' && x.until && p.active && free(db, p, day) >= 0) continue
    x.status = 'Waiting'
    if (p.active && free(db, p, day) >= x.qty) {
      x.status = 'Ready'
      x.until = addDays(day, 2)
    }
  }
  for (const x of records(db, 'referral')) {
    const sale = db.docs.find(
      (d) =>
        d.type === 'Sale' &&
        d.party === x.buyer &&
        d.status === 'Completed' &&
        d.paid === d.total &&
        Number(d.id.split('-').at(-1)) > x.after &&
        d.bill?.merchandise +
          total(
            db.returns.filter((r) => r.doc === d.id && r.status === 'Approved'),
            (r) => r.net ?? r.delta,
          ) >
          0,
    )
    const value = sale ? x.reward : 0
    if (x.issued !== value)
      db.points.unshift({
        party: x.party,
        points: value - x.issued,
        ref: x.id,
        date: day,
        label: value ? 'Referral bonus' : 'Referral reversal',
        earned: false,
      })
    x.issued = value
    x.invoice = sale?.id
  }
}
export function reminders(db, day) {
  const out = []
  function push(type, ref, party, due, detail) {
    if (due && due <= addDays(day, 7)) {
      const key = type + '-' + ref + '-' + due
      if (!records(db, 'dismissed').some((x) => x.key === key))
        out.push({ type, ref, party, due, detail, key })
    }
  }
  for (const d of db.docs)
    if (d.type === 'Sale' && d.status !== 'Cancelled' && d.total > d.paid)
      push(
        'Credit',
        d.id,
        d.party,
        d.dueDate || ((d.originalMethod || d.method) === 'On account' ? addDays(d.date, 30) : null),
        'LKR ' + (d.total - d.paid),
      )
  for (const c of db.cheques)
    if (c.status === 'Pending') push('Cheque', c.id, get(db.docs, c.doc).party, c.due, c.bank)
  for (const x of records(db, 'unit'))
    if (x.status === 'Issued') {
      push('Warranty', x.serial, x.party, x.until, 'Warranty ending')
      const i = records(db, 'inspection').find((y) => y.unit === x.id)
      if (i?.condition === 'Replace') push('Replacement', x.serial, x.party, i.date, i.note)
    }
  for (const l of records(db, 'lead'))
    if (!['Won', 'Lost'].includes(l.stage)) push('Follow-up', l.id, l.party, l.due, l.note)
  for (const x of records(db, 'backorder'))
    if (x.status === 'Ready') push('Restocked', x.id, x.party, x.date, get(db.products, x.sku).size)
  return out.sort((a, b) => a.due.localeCompare(b.due))
}
export const crmActions = {
  'New lead': [
    selling,
    ({ a, db, add }) =>
      add(
        'lead',
        {
          party: get(db.customers, a.party).id,
          source: required(a.source),
          value: amount(a.value, 0),
          note: required(a.note),
          due: date(a.due),
          stage: 'New',
          trail: [],
        },
        'LEAD',
      ),
  ],
  'Update lead': [
    selling,
    ({ a, find, day, u }) => {
      const x = find('lead')
      x.trail.push({ date: day, user: u.id, note: x.note, stage: x.stage })
      return Object.assign(x, {
        stage: choice(a.stage, leadStages),
        due: date(a.due),
        note: required(a.note),
      })
    },
  ],
  'Register company': [
    [],
    ({ db, a, add, rows }) => {
      const party = get(db.customers, a.party).id
      ensure(!companyFor(db, party), 'Already in a company.')
      return add('company', { name: required(a.name), party, buyers: [] }, 'CO')
    },
  ],
  'Add buyer': [
    [],
    ({ db, a, find }) => {
      const r = find('company')
      ensure(!companyFor(db, a.buyer), 'Already in a company.')
      r.buyers.push(get(db.customers, a.buyer).id)
      return r
    },
  ],
  'Remove buyer': [
    [],
    ({ db, a, find }) => {
      const r = find('company')
      ensure(r.buyers.includes(a.buyer))
      r.buyers = r.buyers.filter((x) => x !== a.buyer)
      return r
    },
  ],
  'Request purchase': [
    ['Customer'],
    ({ db, u, a, day, add }) => {
      const company = companyFor(db, u.id),
        p = get(db.products, a.sku)
      ensure(company?.buyers.includes(u.id) && p.active && p.price > 0)
      return add(
        'requisition',
        {
          company: company.id,
          party: u.id,
          sku: p.id,
          qty: amount(a.qty, 1, 999),
          price: priceFor(db, p, u.id, day, true),
          status: 'Pending',
        },
        'PR',
      )
    },
  ],
  'Company decision': [
    ['Customer'],
    ({ db, a, u, day, find }) => {
      const r = find('requisition'),
        co = find('company', r.company),
        p = get(db.products, r.sku)
      ensure(co.party === u.id && r.party !== u.id, 'Company owner only.')
      review(r, u, day, a.approve ? 'Approved' : 'Declined')
      if (a.approve) {
        ensure(
          co.buyers.includes(r.party) && p.active && free(db, p, day) >= r.qty,
          'Check buyer and stock availability.',
        )
        db.deals.unshift({
          id: r.id,
          sku: r.sku,
          party: r.party,
          label: p.name + ' · ' + p.size,
          name: partyName(db, r.party),
          qty: r.qty,
          price: r.price,
          wanted: r.price,
          list: p.price,
          date: day,
          expiry: addDays(day, 7),
          status: 'Accepted',
          channel: 'Corporate',
          messages: [{ date: day, side: 'Sales', body: 'Approved by ' + co.name }],
          company: co.id,
        })
      }
      return r
    },
  ],
  'Dealer terms': [
    [],
    ({ a, db, add, rows }) => {
      const party = get(db.customers, a.party).id,
        rate = amount(a.rate, 0, 95),
        target = amount(a.target)
      for (const x of rows('dealer').filter((x) => x.party === party)) x.status = 'Replaced'
      return add('dealer', { party, rate, target, status: 'Active' })
    },
  ],
  'Set contract': [
    [],
    ({ a, db, day, add, rows }) => {
      const party = get(db.customers, a.party).id,
        p = get(db.products, a.sku)
      for (const c of rows('contract').filter((x) => x.party === party && x.sku === p.id))
        c.status = 'Replaced'
      return add(
        'contract',
        { party, sku: p.id, price: amount(a.price, 1, p.price), until: date(a.until, day), status: 'Active' },
        'CT',
      )
    },
  ],
  'End terms': [
    [],
    ({ a, find }) => {
      const x = find(choice(a.kind, ['dealer', 'contract']))
      x.status = 'Ended'
      return x
    },
  ],
  'Reserve stock': [
    selling,
    ({ db, a, day }) => {
      const d = get(db.docs, a.id)
      ensure(d.type === 'Quote' && d.status === 'Open')
      d.reservedUntil = date(a.until, day, d.expiry)
      return d
    },
  ],
  'Release stock': [
    selling,
    ({ db, a }) => {
      const d = get(db.docs, a.id)
      ensure(d.type === 'Quote')
      delete d.reservedUntil
      return d
    },
  ],
  Backorder: [
    publicDesk,
    ({ db, u, a, day, add, rows }) => {
      const p = get(db.products, a.sku),
        party = u.role === 'Customer' ? u.id : get(db.customers, a.party).id
      ensure(
        p.active && p.price > 0 && free(db, p, day) < amount(a.qty, 1, 999),
        'Stock is available. Add it to the basket.',
      )
      ensure(
        !rows('backorder').some(
          (x) =>
            x.party === party && x.sku === p.id && !['Closed', 'Cancelled', 'Expired'].includes(x.status),
        ),
        'Already on the waiting list.',
      )
      return add('backorder', { party, sku: p.id, originalQty: +a.qty, qty: +a.qty, status: 'Waiting' }, 'BO')
    },
  ],
  'Close backorder': [
    publicDesk,
    ({ u, find }) => {
      const x = find('backorder')
      ensure(u.role !== 'Customer' || x.party === u.id)
      x.status = x.status === 'Ready' ? 'Closed' : 'Cancelled'
      return x
    },
  ],
  'New ticket': [
    publicDesk,
    ({ db, u, a, add }) =>
      add(
        'ticket',
        {
          party: u.role === 'Customer' ? u.id : get(db.customers, a.party).id,
          note: required(a.note),
          category: required(a.category),
          status: 'Open',
          trail: [],
        },
        'CASE',
      ),
  ],
  'Update ticket': [
    selling,
    ({ a, find, u, day }) => {
      const x = find('ticket')
      x.owner = required(a.owner)
      x.status = choice(a.status, ['Assigned', 'Resolved', 'Reopened'])
      if (x.status === 'Reopened') x.escalated = false
      else x.firstReply ??= day
      x.trail.push({ date: day, user: u.id, note: required(a.note), status: x.status })
      return x
    },
  ],
  'Referral reward': [
    [],
    ({ a, db }) => {
      db.referralBonus = amount(a.reward, 0, 100000)
      return { id: 'Bonus' }
    },
  ],
  'Use referral': [
    publicDesk,
    ({ a, db, rows, u, add }) => {
      const buyer = u.role === 'Customer' ? u.id : get(db.customers, a.buyer).id,
        party = get(db.customers, a.party).id
      ensure(
        party !== buyer && db.rewardPlan.active && (db.referralBonus ?? 100) > 0,
        'Choose another referring customer and check rewards.',
      )
      ensure(
        !rows('referral').some((x) => x.buyer === buyer) &&
          !db.docs.some((x) => x.party === buyer && x.type === 'Sale' && x.status !== 'Cancelled'),
        'Only new buyers can use a referral once.',
      )
      return add(
        'referral',
        { buyer, party, issued: 0, reward: db.referralBonus ?? 100, after: db.sequence },
        'REF',
      )
    },
  ],
  'Dismiss reminder': [selling, ({ a, add }) => add('dismissed', { key: required(a.key) })],
}
