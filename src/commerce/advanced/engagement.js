import { renderedTemplate } from './communicationControls.js'
import { get, ensure, choice, required, records, amount, date, selling, review } from '../suite/core.js'
import { companyFor, priceFor, free } from '../suite/crm.js'
import { addDays } from '../orders.js'
import { saveCalendar, calendarRows } from '../../seasons/calendar.js'
import { designs } from '../../seasons/designs.js'
export function quoteBulk(db, party, raw, day) {
  const rows = required(raw)
    .split(/\r?\n/)
    .filter((x) => x.trim())
  if (/^sku,\s*qty$/i.test(rows[0])) rows.shift()
  ensure(rows.length > 0 && rows.length <= 500, 'Use 1 to 500 lines.')
  const seen = new Set()
  return rows.map((row) => {
    const [id, v, ...extra] = row.split(',').map((x) => x.trim()),
      qty = Number(v),
      p = db.products.find((p) => p.id === id)
    const error =
      extra.length || !Number.isSafeInteger(qty) || qty < 1 || qty > 999
        ? 'Check quantity'
        : seen.has(id)
          ? 'Combine duplicate'
          : !p?.active || p.verify
            ? 'Unknown SKU'
            : free(db, p, day) < qty
              ? 'Check stock'
              : ''
    seen.add(id)
    return { id, qty: error ? v : qty, price: p ? priceFor(db, p, party, day, true) : 0, error }
  })
}
function validate(db, r, day) {
  const co = companyFor(db, r.party)
  ensure(co?.id === r.company && co.buyers.includes(r.party), 'Buyer access changed.')
  const current = quoteBulk(db, r.party, r.raw, day)
  ensure(
    !current.some((l, i) => l.error || l.price !== r.lines[i].price),
    'Check stock and contract prices, then resubmit.',
  )
  const limit = co.limits?.[r.party]
  if (limit != null && r.lines.reduce((n, l) => n + l.price * l.qty, 0) > limit)
    ensure(r.exception && r.exception.limit === limit, 'Company spending exception required.')
  return co
}
export function bulkCheckout(db, a, party, day) {
  const r = get(records(db, 'bulk'), a.bulk),
    co = validate(db, r, day)
  ensure(
    r.status === 'Approved' && r.party === party && !a.deal && co.party === r.reviewedBy,
    'Order unavailable.',
  )
  ensure(
    r.lines.length === a.lines?.length &&
      r.lines.every((l, i) => ['id', 'qty', 'price'].every((k) => l[k] === a.lines[i][k])),
    'Approved lines changed.',
  )
  return r
}
export const preferences = (db, party) => records(db, 'preference').find((r) => r.party === party)
function allowed(db, a) {
  const p = preferences(db, a.party)
  ensure(
    p && p.channel !== 'Off' && p.channel === a.channel && a.language === p.language && p[a.topic] === 'Yes',
    'Check current consent, language and channel.',
  )
}
export function ticketStage(r, day) {
  if (r.status === 'Resolved') return 'Resolved'
  if (!r.resolveBy) return 'Set deadlines'
  if (r.resolveBy < day) return 'Resolution overdue'
  if (!r.firstReply && r.replyBy < day) return 'Reply overdue'
  return r.firstReply ? 'In progress' : 'Awaiting reply'
}
function applyDesign(db, r, value) {
  db.seasonCalendar = saveCalendar(db.seasonCalendar, {
    id: r.event,
    mode: 'design',
    revision: db.seasonCalendar?.revision || 0,
    design: value,
  }).calendar
}
export const engagementActions = {
  'Create offer': [
    [],
    ({ add, a, day }) => {
      const from = date(a.from, day)
      return add(
        'offerBudget',
        {
          name: required(a.name),
          from,
          to: date(a.to, from),
          days: amount(a.days, 1, 3650),
          remind: amount(a.remind, 0, Number(a.days)),
          budget: amount(a.budget),
          spent: 0,
        },
        'OFF',
      )
    },
  ],
  'Award points': [
    selling,
    ({ find, a, db, day, add, rows }) => {
      const r = find('offerBudget'),
        party = get(db.customers, a.party).id,
        n = amount(a.points, 1, r.budget - r.spent)
      ensure(day >= r.from && day <= r.to && db.rewardPlan.active, 'Offer unavailable.')
      ensure(!rows('offerAward').some((x) => x.party === party && x.offer === r.id), 'Already awarded.')
      const until = addDays(day, r.days),
        award = add('offerAward', { party, offer: r.id, points: n, until }, 'PTS')
      db.points.unshift({
        party,
        ref: award.id,
        points: n,
        label: r.name,
        date: day,
        until,
        reminder: addDays(until, -r.remind),
      })
      r.spent += n
      return award
    },
  ],
  'Import bulk order': [
    ['Customer'],
    ({ db, u, a, day, add, find }) => {
      const co = companyFor(db, u.id)
      ensure(co?.buyers.includes(u.id), 'Company buyer access required.')
      const lines = quoteBulk(db, u.id, a.lines, day)
      const data = {
        company: co.id,
        party: u.id,
        raw: a.lines,
        po: a.po?.trim() || '',
        site: a.site?.trim() || '',
        exception: null,
        lines,
        status: lines.some((l) => l.error) ? 'Fix lines' : 'Pending',
      }
      if (a.id) {
        const r = find('bulk')
        ensure(r.party === u.id && ['Fix lines', 'Rejected', 'Pending'].includes(r.status))
        return Object.assign(r, data)
      }
      return add('bulk', data, 'BULK')
    },
  ],
  'Review bulk order': [
    ['Customer'],
    ({ db, a, u, day, find }) => {
      const r = find('bulk'),
        co = find('company', r.company)
      ensure(co.party === u.id && r.party !== u.id, 'Company owner approval required.')
      if (a.status === 'Approved') {
        if (a.note?.trim()) r.exception = { note: a.note.trim(), limit: co.limits?.[r.party], by: u.id }
        validate(db, r, day)
      }
      return review(r, u, day, choice(a.status, ['Approved', 'Rejected']))
    },
  ],
  'Save communication preferences': [
    ['Customer'],
    ({ db, u, a, add }) => {
      ensure(u.role === 'Customer')
      const data = {
        party: u.id,
        channel: choice(a.channel, ['SMS', 'WhatsApp', 'Email', 'Off']),
        language: choice(a.language, ['English', 'සිංහල', 'தமிழ்']),
        Marketing: choice(a.Marketing, ['No', 'Yes']),
        Orders: choice(a.Orders, ['Yes', 'No']),
        Service: choice(a.Service, ['Yes', 'No']),
      }
      return add('preference', data, 'OPT')
    },
  ],
  'Queue message': [
    selling,
    ({ db, a, rows, add, day }) => {
      const p = preferences(db, a.party),
        topic = choice(a.topic, ['Marketing', 'Orders', 'Service']),
        ref = required(a.reference)
      ensure(p, 'No communication preferences saved.')
      const data = {
        party: p.party,
        language: p.language,
        channel: p.channel,
        topic,
        reference: ref,
        ...(a.template?renderedTemplate(db,a.template,p.party,topic,ref,day,p):{note:required(a.note)}),
      }
      allowed(db, data)
      ensure(
        !rows('outgoing').some((r) => r.reference === ref && r.party === p.party && r.topic === topic),
        'Message already queued.',
      )
      return add('outgoing', { ...data, status: 'Queued', attempts: [] }, 'MSG')
    },
  ],
  'Simulate delivery': [
    selling,
    ({ a, find, db, day }) => {
      const r = find('outgoing')
      ensure(r.status !== 'Delivered', 'Already delivered.')
      allowed(db, r)
      if(r.template)ensure(get(records(db,'messageTemplate'),r.template).status==='Approved','Template retired; review current message.')
      r.status = choice(a.status, ['Delivered', 'Failed'])
      r.attempts.push({ day, status: r.status })
      return r
    },
  ],
  'Queue consented fallback': [selling,({a,db,day,find,u})=>{
    const r=find('outgoing'),p=preferences(db,r.party)
    ensure(r.status==='Failed'&&p&&p.channel!==r.channel,'Failed message and independently updated channel consent required.')
    const next={...r,language:p.language,channel:p.channel}
    allowed(db,next)
    const message=renderedTemplate(db,a.template,r.party,r.topic,r.reference,day,p)
    ;(r.fallbacks??=[]).push({day,user:u.id,channel:r.channel,language:r.language,template:r.template,note:r.note,reason:required(a.note)})
    return Object.assign(r,{...message,language:p.language,channel:p.channel,status:'Queued'})
  }],
  'Set deadlines': [
    selling,
    ({ a, db, find, day }) => {
      const r = find('ticket'),
        replyBy = date(a.replyBy, r.date)
      if (a.ref) {
        const ref = [...db.docs.filter((d) => d.type === 'Sale'), ...records(db, 'claim')].find(
          (x) => x.id === a.ref && x.party === r.party,
        )
        ensure(ref, 'Use this customer’s invoice or warranty claim.')
      }
      Object.assign(r, {
        priority: choice(a.priority, ['Critical', 'High', 'Normal']),
        replyBy,
        resolveBy: date(a.resolveBy, replyBy),
        ref: a.ref,
        supervisor: required(a.supervisor),
      })
      return r
    },
  ],
  'Escalate ticket': [
    selling,
    ({ a, find, day, u }) => {
      const r = find('ticket')
      ensure(
        ticketStage(r, day).endsWith('overdue') && r.escalated !== true,
        'Escalate an overdue case once.',
      )
      r.escalated = true
      r.owner = r.supervisor
      r.trail.push({ date: day, user: u.id, note: required(a.note), status: 'Escalated to ' + r.owner })
      return r
    },
  ],
  'Save design draft': [
    selling,
    ({ a, add, db }) => {
      const event = get(calendarRows(db.seasonCalendar), a.event)
      return add(
        'designDraft',
        {
          event: event.id,
          name: event.name,
          theme: event.theme,
          design: get(designs[event.theme], a.design).id,
          branch: db.branchId || 'HQ',
          revision: db.seasonCalendar?.revision || 0,
          status: 'Draft',
        },
        'ART',
      )
    },
  ],
  'Approve design': [
    [],
    ({ find, u, day }) => {
      const r = find('designDraft')
      ensure(r.status === 'Draft' && r.user !== u.id, 'A different manager must approve the draft.')
      r.status = 'Approved'
      r.approved = u.id
      r.approvedOn = day
      return r
    },
  ],
  'Publish design': [
    [],
    ({ find, db, day, u }) => {
      const r = find('designDraft')
      ensure(
        r.status === 'Approved' &&
          r.branch === (db.branchId || 'HQ') &&
          r.revision === (db.seasonCalendar?.revision || 0),
        'Calendar changed. Create a fresh draft.',
      )
      r.previous = get(calendarRows(db.seasonCalendar), r.event).design
      applyDesign(db, r, r.design)
      r.status = 'Published'
      r.publisher = u.id
      r.published = day
      r.liveRevision = db.seasonCalendar.revision
      return r
    },
  ],
  'Roll back design': [
    [],
    ({ db, find, day }) => {
      const r = find('designDraft')
      ensure(
        r.status === 'Published' && r.liveRevision === db.seasonCalendar?.revision,
        'A newer calendar version exists.',
      )
      applyDesign(db, r, r.previous)
      r.status = 'Rolled back'
      r.reverted = day
      return r
    },
  ],
}
