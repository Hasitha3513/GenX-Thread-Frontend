import { z } from 'zod'
import { companyCode } from './companyLogin'

// Synthetic HMTP agreement. All amounts are LKR minor units. No provider data.
const group = 'HMTP-G1'
export const seatRate = 100000
export const reportsRate = 150000
const day = z.string().date()
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const money = z.number().int().positive().safe()
const line = z
  .object({
    kind: z.enum(['PRODUCT_SEAT', 'PRODUCT_ADDON', 'ONE_TIME_SERVICE']),
    label: z.string().min(1),
    grossMinor: money,
  })
  .strict()
const attempt = z
  .object({
    ref: z.string().trim().min(1).max(80),
    day,
    amount: money,
    state: z.enum(['CONFIRMED', 'UNKNOWN', 'FAILED']),
  })
  .strict()
const invoice = z
  .object({
    id: z.string(),
    period: month,
    due: day,
    totalMinor: money,
    lines: z.array(line).min(1),
    payments: z.array(attempt),
  })
  .strict()
export type Bill = z.infer<typeof invoice>
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const numberFor = (period: string) => 'GX-HMTP-' + period.replace('-', '')
export function shift(month: string, offset: number) {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1))
    .toISOString()
    .slice(0, 7)
}
export const subscription = z
  .object({
    tenant: z.literal(companyCode),
    group: z.literal(group),
    currency: z.literal('LKR'),
    plan: z.literal('TREAD-DEMO-1'),
    revision: z.number().int().nonnegative().safe(),
    payer: z.object({ expires: day, limit: money }).strict().nullable(),
    assignments: z
      .array(z.object({ day, seats: z.number().int().min(5).max(10000), reports: z.boolean() }).strict())
      .min(1),
    bills: z.array(invoice).min(1),
    events: z.array(
      z.object({ day, actor: z.enum(['admin', 'accounts']), detail: z.string(), revision: money }).strict(),
    ),
  })
  .strict()
  .refine((s) => {
    const refs = new Set<string>()
    return (
      s.assignments[0]?.day === s.bills.at(-1)?.period + '-01' &&
      s.assignments.every((a, i) => !i || a.day > (s.assignments[i - 1]?.day || '')) &&
      s.bills.every((b, i) => {
        const prev = s.bills[i - 1]
        if (
          b.id !== numberFor(b.period) ||
          b.due !== shift(b.period, 1) + '-07' ||
          (prev && b.period !== shift(prev.period, -1))
        )
          return false
        if (
          b.totalMinor !== sum(b.lines.map((l) => l.grossMinor)) ||
          sum(b.payments.filter((p) => p.state !== 'FAILED').map((p) => p.amount)) > b.totalMinor
        )
          return false
        return (
          b.payments.every((p) => {
            if (refs.has(p.ref)) return false
            refs.add(p.ref)
            return true
          }) && b.payments.filter((p) => p.state === 'UNKNOWN').length <= 1
        )
      })
    )
  }, 'Invalid subscription history')
export type Book = z.infer<typeof subscription>
export type Identity = { id: string; role: string; readOnly?: boolean }
export function candidate(user: Identity | null | undefined, branch: string) {
  if (branch !== 'HQ' || !user || user.readOnly) return null
  if (user.id === 'admin' && user.role === 'Manager') return 'owner'
  if (user.id === 'accounts' && user.role === 'Accounts') return 'payer'
  return null
}
export function member(user: Identity | null | undefined, branch: string, book: Book, today: string) {
  const role = candidate(user, branch)
  return role === 'payer' && (!book.payer || book.payer.expires <= today) ? null : role
}
export function paymentReference(input: string) {
  const ref = input.trim()
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(ref))
    throw Error(
      'Use a payment reference of 1–64 letters, digits, underscores or hyphens starting with a letter or digit.',
    )
  return ref.toUpperCase()
}

export function parseAmount(text: string) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(text.trim())
  if (!match) throw Error('Enter a positive amount with up to two decimals.')
  const value = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (!value) throw Error('Enter a positive amount.')
  return value
}

export function projection(b: Bill, today: string) {
  const appliedMinor = sum(b.payments.filter((p) => p.state === 'CONFIRMED').map((p) => p.amount))
  const exposureMinor = sum(b.payments.filter((p) => p.state === 'UNKNOWN').map((p) => p.amount))
  const outstandingMinor = b.totalMinor - appliedMinor
  return {
    appliedMinor,
    exposureMinor,
    outstandingMinor,
    collectibleMinor: outstandingMinor,
    overdueMinor: today > b.due ? outstandingMinor : 0,
    availableMinor: exposureMinor ? 0 : outstandingMinor,
    collectionBlock: exposureMinor ? 'UNKNOWN_ATTEMPT' : 'NONE',
  }
}
export function status(b: Bill, today: string) {
  const p = projection(b, today)
  return p.exposureMinor
    ? 'Checking payment'
    : !p.outstandingMinor
      ? 'Paid'
      : p.overdueMinor
        ? 'Overdue'
        : p.appliedMinor
          ? 'Part paid'
          : 'Unpaid'
}

export function estimate(book: Pick<Book, 'assignments'>, period: string): Bill {
  const next = shift(period, 1)
  const days = Math.round((Date.parse(next + '-01') - Date.parse(period + '-01')) / 86400000)
  let seatDays = 0,
    reportsDays = 0
  for (let i = 1; i <= days; i++) {
    const current = period + '-' + String(i).padStart(2, '0')
    const assignment = book.assignments.filter((a) => a.day <= current).at(-1)
    if (!assignment) throw Error('No agreed rate for this period.')
    seatDays += assignment.seats
    if (assignment.reports) reportsDays++
  }
  // Half-up once per line. The fixture uses an exclusive zero-tax policy.
  const prorate = (amount: number) => Math.floor((2 * amount + days) / (2 * days))
  const lines: Bill['lines'] = [
    {
      kind: 'PRODUCT_SEAT',
      label: 'GenX Tread · ' + seatDays + ' seat-days / ' + days,
      grossMinor: prorate(seatDays * seatRate),
    },
  ]
  if (reportsDays)
    lines.push({
      kind: 'PRODUCT_ADDON',
      label: 'Reports · ' + reportsDays + ' days / ' + days,
      grossMinor: prorate(reportsDays * reportsRate),
    })
  if (period === book.assignments[0]?.day.slice(0, 7))
    lines.push({ kind: 'ONE_TIME_SERVICE', label: 'One-time connection', grossMinor: 500000 })
  return {
    id: numberFor(period),
    period,
    due: next + '-07',
    totalMinor: sum(lines.map((l) => l.grossMinor)),
    lines,
    payments: [],
  }
}
export function begin(today: string): Book {
  const start = shift(today.slice(0, 7), -2)
  const assignments = [{ day: start + '-01', seats: 5, reports: false }]
  const first = estimate({ assignments }, start)
  first.payments.push({
    ref: 'DEMO-OPENING',
    amount: first.totalMinor,
    day: shift(start, 1) + '-02',
    state: 'CONFIRMED',
  })
  return {
    tenant: companyCode,
    group,
    currency: 'LKR',
    plan: 'TREAD-DEMO-1',
    revision: 0,
    payer: null,
    assignments,
    bills: [estimate({ assignments }, shift(start, 1)), first],
    events: [],
  }
}
export function history(book: Book, today: string): Book {
  const result = { ...book, bills: [...book.bills] }
  const current = today.slice(0, 7)
  let next = shift(result.bills[0]?.period || current, 1)
  if (next > current || (book.assignments.at(-1)?.day || '') > today)
    throw Error('Check the billing date before continuing.')
  for (let i = 0; next < current; i++) {
    if (i >= 120) throw Error('Check the billing period before continuing.')
    result.bills.unshift(estimate(book, next))
    next = shift(next, 1)
  }
  return result
}

export type Command =
  | { type: 'payer'; enabled: true; expires: string; limit: number }
  | { type: 'payer'; enabled: false }
  | { type: 'addon'; enabled: boolean }
  | { type: 'seats'; count: number }
  | { type: 'pay'; id: string; amount: number; timeout: boolean; ref: string }
  | { type: 'resolve'; id: string; ref: string; success: boolean }

export function change(book: Book, actor: Identity, branch: string, cmd: Command, today: string): Book {
  const role = member(actor, branch, book, today)
  if (!role || (cmd.type === 'payer' ? role !== 'owner' : role !== 'payer'))
    throw Error('Subscription permission required.')
  const data = subscription.parse(history(book, today))
  let detail: string
  if (cmd.type === 'payer') {
    if (cmd.enabled === Boolean(data.payer && data.payer.expires > today))
      throw Error('Appointment already recorded.')
    if (
      cmd.enabled &&
      (cmd.expires <= today || !day.safeParse(cmd.expires).success || !money.safeParse(cmd.limit).success)
    )
      throw Error('Choose a future expiry and a positive limit.')
    data.payer = cmd.enabled ? { expires: cmd.expires, limit: cmd.limit } : null
    detail = cmd.enabled
      ? 'Accounts appointed until ' + cmd.expires + ' · limit LKR ' + (cmd.limit / 100).toFixed(2)
      : 'Payer access revoked'
  } else if (cmd.type === 'addon' || cmd.type === 'seats') {
    const prior = data.assignments.at(-1)
    if (!prior) throw Error('Missing agreement.')
    const current = { ...prior, day: today }
    if (cmd.type === 'addon') current.reports = cmd.enabled
    else current.seats = cmd.count
    if (current.seats === prior.seats && current.reports === prior.reports) throw Error('Plan unchanged.')
    if (current.seats * seatRate + (current.reports ? reportsRate : 0) > (data.payer?.limit ?? 0))
      throw Error('The monthly commitment exceeds the payer limit.')
    if (prior.day === today) data.assignments.pop()
    data.assignments.push(current)
    detail =
      cmd.type === 'seats'
        ? 'Accepted ' + current.seats + ' seats'
        : current.reports
          ? 'Reports added'
          : 'Reports removed'
  } else {
    const b = data.bills.find((item) => item.id === cmd.id)
    if (!b) throw Error('Invoice unavailable.')
    if (cmd.type === 'pay') {
      const p = projection(b, today)
      if (cmd.amount > (data.payer?.limit ?? 0)) throw Error('Amount exceeds the payer limit.')
      if (p.exposureMinor) throw Error('Await the original payment result.')
      if (!Number.isSafeInteger(cmd.amount) || cmd.amount <= 0 || cmd.amount > p.availableMinor)
        throw Error('Enter an amount within the available balance.')
      const ref = paymentReference(cmd.ref)
      if (data.bills.some((i) => i.payments.some((a) => a.ref.toUpperCase() === ref)))
        throw Error('Payment reference already used.')
      b.payments.push({
        amount: cmd.amount,
        day: today,
        ref,
        state: cmd.timeout ? 'UNKNOWN' : 'CONFIRMED',
      })
      detail = cmd.timeout ? 'Payment awaiting evidence' : 'Payment confirmed'
    } else {
      const a = b.payments.find((i) => i.ref === cmd.ref && i.state === 'UNKNOWN')
      if (!a) throw Error('This payment is no longer pending.')
      a.state = cmd.success ? 'CONFIRMED' : 'FAILED'
      detail = cmd.success ? 'Provider success confirmed' : 'Provider failure confirmed'
    }
    detail += ' · ' + b.id + ' · ' + (cmd.type === 'pay' ? paymentReference(cmd.ref) : cmd.ref)
  }
  data.revision++
  data.events.unshift({
    day: today,
    actor: role === 'owner' ? 'admin' : 'accounts',
    detail,
    revision: data.revision,
  })
  return subscription.parse(data)
}

// Revision 9, chapter 43. Never export private evidence, HR data or the grant itself.
export function invoiceView(book: Book, id: string, asOf: Date) {
  const bill = book.bills.find((b) => b.id === id)
  if (!bill) throw Error('Invoice unavailable.')
  const today = new Date(asOf.getTime() + 19800000).toISOString().slice(0, 10)
  const p = projection(bill, today)
  const revision = 1 + bill.payments.filter((a) => a.state === 'CONFIRMED').length
  return {
    id: bill.id,
    groupId: book.group,
    currency: book.currency,
    asOf: asOf.toISOString(),
    dueDate: bill.due,
    state: p.outstandingMinor ? 'ISSUED' : 'PAID',
    totalMinor: bill.totalMinor,
    netMinor: bill.totalMinor,
    taxMinor: 0,
    creditMinor: 0,
    debitMinor: 0,
    disputedMinor: 0,
    reservedMinor: 0,
    ...p,
    lines: bill.lines.map((line, i) => ({
      ...line,
      id: bill.id + '-' + (i + 1),
      sourceKey: book.plan + '/' + bill.period + '/' + line.kind,
      productId: 'tread',
      balanceRevision: revision,
      netMinor: line.grossMinor,
      taxMinor: 0,
    })),
  }
}
