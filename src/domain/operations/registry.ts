import {
  active,
  authorized,
  check,
  clean,
  get,
  key,
  normalize,
  reader,
  tickets,
  type Context,
  type DB,
  type Evidence,
  type Flow,
  type Ticket,
  type User,
} from './model.ts'
import { financeFlows } from './finance.ts'
import { logisticsFlows } from './logistics.ts'
import { commerceFlows } from './commerce.ts'
import { governanceFlows } from './governance.ts'
import { integrationFlows } from './integration.ts'
import { postingFlows } from './posting.ts'
import { followUps } from './followUp.ts'
export const flows: Flow[] = [
  ...postingFlows,
  ...integrationFlows,
  ...governanceFlows,
  ...commerceFlows,
  ...financeFlows,
  ...logisticsFlows,
  ...followUps,
]
type Args = {
  available: Context['available']
  addPayItem: Context['addPayItem']
  reorder: Context['reorder']
  cash: Context['cash']
  db: DB
  u: User
  a: Record<string, unknown>
  day: string
  ledger: Context['ledger']
  tax: Context['tax']
  add: (kind: string, data: object, prefix: string) => Ticket
}
export const operationName = (f: Flow, step: string) => step + ' · ' + f.id + ' ' + f.name
export const stages = ['Submit', 'Review', 'Withdraw', 'Close'] as const
type Stage = (typeof stages)[number]
function verify(result: Evidence) {
  for (const v of Object.values(result))
    check(typeof v === 'string' || Number.isFinite(v), 'Invalid calculated value.')
  return result
}
export function processControl(
  { db, u, a, day, ledger, tax, add, cash, available, addPayItem, reorder }: Args,
  flow: Flow,
  step: Stage,
) {
  check(authorized(flow, u), 'This workflow is outside your role.')
  check(!db.branchId || flow.area !== 'Subscriber records', 'Subscriber records require head office.')
  const list = tickets(db, flow.id)
  const current = step === 'Submit' ? undefined : get(list, clean(a.id))
  if (current) check(reader(current, u), 'Restricted case.')
  const reference = current?.reference ?? clean(a.reference, 48).toUpperCase()
  const reason = clean(a.note, 300)
  const v = current?.values ?? normalize(db, flow, a)
  const ctx: Context = {
    db,
    u,
    day,
    v,
    reference,
    tax,
    ledger,
    cash,
    available,
    addPayItem,
    reorder,
    active: (id) => active(db, id),
    unique: (field) => {
      check(
        !list.some((t) => t.status === 'Approved' && t !== current && key(t.values[field]) === key(v[field])),
        'Already approved for this ' + field + '.',
      )
    },
  }
  if (!current) {
    if (v.paper)
      check(
        !list.some((t) => t.status === 'Pending' && t.values.paper === v.paper),
        'This workpaper already has an open request.',
      )
    check(!list.some((t) => key(t.reference) === reference), 'Reference already recorded in this workflow.')
    check(reader({ flow: flow.id, values: v } as Ticket, u), 'Restricted case.')
    const result = verify(flow.calculate(ctx))
    return add(
      'control',
      { flow: flow.id, reference, values: v, result, status: 'Pending', note: reason },
      'CTRL',
    )
  }
  check(a.status === current.status, 'Record changed. Refresh the queue.')
  if (step === 'Close') {
    check(
      current.status === 'Approved' && !flow.permanent && current.reviewer !== u.id,
      'A second operator must close an active record.',
    )
    if (flow.area === 'Workpaper actions')
      check(current.user === u.id, 'Only the responsible maker can complete this action.')
    flow.finish?.(ctx, current)
    return Object.assign(current, { status: 'Closed', closed: day, closedBy: u.id, closingNote: reason })
  }
  check(current.status === 'Pending', 'The decision has already been recorded.')
  if (step === 'Withdraw') {
    check(current.user === u.id, 'Only the maker can withdraw this request.')
    return Object.assign(current, { status: 'Withdrawn', reason, reviewed: day })
  }
  check(current.user !== u.id, 'Independent review required.')
  check(
    ['Approved', 'Declined'].includes(String(a.decision)) && typeof a.decision === 'string',
    'Choose a decision.',
  )
  if (a.decision === 'Approved') {
    normalize(db, flow, current.values)
    const fresh = verify(flow.calculate(ctx))
    check(
      JSON.stringify(fresh) === JSON.stringify(current.result),
      'Source changed. Decline this request and submit a new one.',
    )
    flow.apply?.(ctx, current)
  }
  return Object.assign(current, { status: a.decision, reason, reviewed: day, reviewer: u.id })
}
