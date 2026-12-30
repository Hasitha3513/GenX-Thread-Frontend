import { z } from 'zod'
import { projection, estimate, shift, status, type Bill, type Book } from './subscription'

// Tread posts completed months in arrears. This describes invoices only.
// A payment cannot change a staff grant or a provider's service expiry.
export function portfolio(book: Book, today: string) {
  let settledThrough: string | null = null,
    firstGap: string | null = null,
    laterPaid = 0
  let outstanding = 0,
    available = 0,
    overdue = 0,
    pending = 0,
    applied = 0
  for (const bill of [...book.bills].reverse()) {
    const p = projection(bill, today)
    outstanding += p.outstandingMinor
    available += p.availableMinor
    overdue += p.overdueMinor
    pending += p.exposureMinor
    applied += p.appliedMinor
    if (p.outstandingMinor) firstGap ??= bill.id
    else if (firstGap) laterPaid++
    else settledThrough = bill.period
  }
  const next = shift(today.slice(0, 7), 1)
  const closes = new Date(Date.parse(next + '-01') - 86400000).toISOString().slice(0, 10)
  return {
    outstanding,
    available,
    overdue,
    pending,
    applied,
    firstGap,
    settledThrough,
    laterPaid,
    closes,
    due: next + '-07',
  }
}

export const filters = {
  all: 'All invoices',
  open: 'Outstanding',
  payable: 'Available to pay',
  overdue: 'Overdue',
  checking: 'Checking payment',
  paid: 'Paid',
}
export type Filter = keyof typeof filters
export function filterBills(book: Book, today: string, query: string, filter: Filter) {
  const key = query.trim().toUpperCase()
  return book.bills.filter((b) => {
    const p = projection(b, today)
    const matches = {
      all: true,
      open: p.outstandingMinor > 0,
      payable: p.availableMinor > 0,
      overdue: p.overdueMinor > 0,
      checking: p.exposureMinor > 0,
      paid: p.outstandingMinor === 0,
    }
    return (
      matches[filter] &&
      (!key ||
        b.period.includes(key) ||
        b.id.includes(key) ||
        b.payments.some((a) => a.ref.toUpperCase().includes(key)))
    )
  })
}

export function statement(bills: Bill[], today: string) {
  return [
    [
      'Invoice',
      'Month',
      'Due',
      'Status',
      'Total LKR',
      'Applied LKR',
      'Outstanding LKR',
      'Overdue LKR',
      'Unconfirmed LKR',
      'Available LKR',
    ],
    ...bills.map((b) => {
      const p = projection(b, today)
      return [
        b.id,
        b.period,
        b.due,
        status(b, today),
        ...[
          b.totalMinor,
          p.appliedMinor,
          p.outstandingMinor,
          p.overdueMinor,
          p.exposureMinor,
          p.availableMinor,
        ].map((n) => (n / 100).toFixed(2)),
      ]
    }),
  ]
}

export function scenario(book: Book, today: string, proposal: Book['assignments'][number]) {
  const month = today.slice(0, 7)
  if (
    !z.string().date().safeParse(proposal.day).success ||
    proposal.day < today ||
    proposal.day.slice(0, 7) !== month
  )
    throw Error('Choose today or a later day in this month.')
  if (!Number.isInteger(proposal.seats) || proposal.seats < 5 || proposal.seats > 10000)
    throw Error('Use 5 to 10,000 whole seats.')
  const proposed = { assignments: [...book.assignments.filter((a) => a.day < proposal.day), proposal] }
  const nextPeriod = shift(month, 1)
  const days = (Date.parse(nextPeriod + '-01') - Date.parse(proposal.day)) / 86400000
  const current = estimate(proposed, month).totalMinor
  const next = estimate(proposed, nextPeriod).totalMinor
  const limit = book.payer && book.payer.expires > proposal.day ? book.payer.limit : null
  return { current, next, nextPeriod, days, limit, exceedsLimit: limit !== null && next > limit }
}

type Alert = { id: string; title: string; detail: string }
export function subscriptionAlerts(book: Book, today: string): Alert[] {
  const result: Alert[] = []
  const summary = portfolio(book, today)
  const first = book.bills.find((b) => b.id === summary.firstGap)
  const pending = book.bills.filter((b) => projection(b, today).exposureMinor > 0)
  if (pending.length)
    result.push({
      id: 'check-' + book.revision,
      title: 'Subscription payment check pending',
      detail: pending.length + ' awaiting confirmation. Do not retry these invoices.',
    })
  if (first && (!pending.length || summary.available > 0)) {
    const overdue = summary.overdue > 0
    result.push({
      id: 'balance-' + book.bills.length + '-' + book.revision + '-' + overdue,
      title: overdue ? 'Subscription overdue' : 'Subscription balance due',
      detail: 'Earliest open invoice · ' + first.id + ' · Due ' + first.due,
    })
  }
  if (book.payer) {
    const left = (Date.parse(book.payer.expires) - Date.parse(today)) / 86400000
    if (left <= 7)
      result.push({
        id: 'expiry-' + book.revision + '-' + (left <= 0),
        title: left <= 0 ? 'Billing access expired' : 'Billing access expires soon',
        detail: 'Accounts · ' + book.payer.expires + ' · Review payer access at head office.',
      })
  }
  return result
}
