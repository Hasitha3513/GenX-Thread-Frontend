import { definitionFor, normalize, type Values } from '../standards/scenarios.ts'
import {
  check,
  choice,
  date,
  get,
  link,
  text,
  tickets,
  type Context,
  type Evidence,
  type Flow,
  type Ticket,
} from './model.ts'

// A workpaper is never a transaction. A second, explicitly requested decision assigns
// a dated task to the maker. Only the two documented handoffs may create source rows.
const nextSteps: Record<string, string> = {
  'M03.02': 'Confirm the cost pool split against the effective allocations.',
  'M03.06': 'Publish the calendar exception to the roster coordinator.',
  'M03.08': 'Record a dated reference rate for currency review.',
  'M04.04': 'Escalate unresolved decisions to the named response owner.',
  'M08.06': 'Reconcile the revaluation difference with the closing schedule.',
  'M08.11': 'Compare the completed milestone with the source sale before posting separately.',
  'M09.03': 'Reconcile the assessed period and retain the payment reference.',
  'M09.05': 'Document reviewer adjustments to the provisional income tax calculation.',
  'M10.06': 'Compare the proposed repayment with available funds before accepting terms.',
  'M10.09': 'Arrange renewal or release before the guarantee expires.',
  'M11.04': 'Verify the projected balance against latest cash movements.',
  'M13.01': 'Confirm travel authorization and retain advance evidence.',
  'M13.03': 'Reconcile reimbursement or recovery against payment evidence.',
  'M13.04': 'Sign off a balanced card statement against receipts and charges.',
  'M14.01': 'Assign capacity shortfalls for recruiting review.',
  'M14.07': 'Record the outcome and evidence of the probation discussion.',
  'M14.08': 'Arrange the approved transfer with the personnel team.',
  'M14.09': 'Confirm the next goals with the employee after review.',
  'M14.10': 'Schedule renewal before the certificate expires.',
  'M15.04': 'Verify overtime against attendance before payroll preparation.',
  'M15.05': 'Reconcile this year’s approved leave with the accrual.',
  'M16.03':
    'Approval adds new bonus, arrears and recovery items to an unlocked payroll period. Verify them in HR before running payroll.',
  'M17.04': 'Schedule the next opportunity contact or record the outcome.',
  'M17.05': 'Assign an action on the gap to the territory target.',
  'M18.02': 'Check available stock and confirm the proposed release with the customer.',
  'M20.05': 'Reconcile the exact net settlement before signing off the batch.',
  'M22.08': 'Confirm the remaining supplier quantity and settlement evidence.',
  'M22.09': 'Verify current free quantities for both kit components before picking.',
  'M23.07': 'Match the actual receipt and outbound lines before staging.',
  'M24.08': 'Confirm the agreed freight charge with the selected carrier.',
  'M24.10': 'Resolve capacity constraints before scheduling dispatch.',
  'M25.03': 'Assign repair follow-up and document the return to service.',
  'M25.04': 'Verify spare availability and confirm the work order.',
  'M30.02': 'Obtain documentary cover for the proposed shipment.',
  'M30.03': 'Reconcile accepted purchase quantities with landed cost evidence.',
  'M35.02': 'Resolve forecast demand against available and planned supply.',
  'M35.03':
    'Approval proposes a supplier reorder policy in Supply desk. Finance still reviews it independently. Internal transfers stay with stock control.',
  'M35.04': 'Recheck free units before making a commitment. This does not reserve stock.',
  'M39.01': 'Assign a dated objective review against measured progress.',
  'M39.02': 'Obtain the investment decision against the proposal.',
  'M39.03': 'Confirm the selection fits the portfolio ceiling.',
  'M39.04': 'Review realized benefits against the approved investment.',
}
const money = (v: Values, k: string) => Number(v[k])
function verifySource(id: string, c: Context, values: Values, result: Evidence) {
  const { available, db, day, v } = c
  const n = (k: string) => money(values, k),
    s = (k: string) => String(values[k])
  const sku = s('sku')
  const prior = tickets(db, id).filter((t) => ['Approved', 'Closed'].includes(t.status))
  const match = (...keys: string[]) =>
    prior.some((t) => keys.every((k) => t.result['Input · ' + k] === values[k]))
  const noRepeat = (...keys: string[]) => check(!match(...keys), 'This source has already been released.')
  switch (id) {
    case 'M03.06':
    case 'M03.02': {
      const key = id === 'M03.06' ? 'calendar' : 'centre'
      check(
        !prior.some(
          (t) =>
            String(t.result['Input · ' + key]).toUpperCase() === s(key).toUpperCase() &&
            String(t.result['Input · start']) <= s('end') &&
            s('start') <= String(t.result['Input · end']),
        ),
        'Effective dates overlap an existing release.',
      )
      break
    }
    case 'M03.08':
      noRepeat('currency', 'on')
      break
    case 'M08.06':
      noRepeat('account', 'on')
      break
    case 'M08.11': {
      const sale = get(db.docs, s('sale'))
      check(n('contract') <= Number(sale.total), 'Contract exceeds the linked sale.')
      result.Invoice = Number(sale.total)
      result.Status = String(sale.status)
      noRepeat('sale', 'done')
      break
    }
    case 'M04.04':
      check(String(v.due) <= s('escalation'), 'Follow up by the escalation date.')
      break
    case 'M09.03':
      noRepeat('start', 'end')
      break
    case 'M10.09':
    case 'M14.10':
      check(String(v.due) <= s('end'), 'Follow up before expiry.')
      break
    case 'M11.04':
      result['Recorded net movements'] = db.cash.reduce((a, x) => a + Number(x.amount), 0)
      break
    case 'M13.04':
      check(result['Unreconciled difference'] === 0, 'Card statement has unmatched charges.')
      noRepeat('statement')
      break
    case 'M14.09':
      noRepeat('employee', 'start', 'end')
      break
    case 'M14.08':
      noRepeat('employee', 'effective')
      break
    case 'M15.04':
      noRepeat('employee', 'on')
      break
    case 'M15.05': {
      const taken = db.ops
        .filter(
          (x) =>
            x.kind === 'absence' &&
            x.employee === values.employee &&
            x.leaveType === values.leave &&
            x.status === 'Approved' &&
            x.start?.startsWith(day.slice(0, 4)),
        )
        .reduce((t, x) => t + Number(x.days), 0)
      check(taken === n('taken'), 'Reconcile current approved leave days first.')
      result['Recorded days'] = taken
      break
    }
    case 'M16.03': {
      noRepeat('employee', 'period')
      check(s('period') > (db.closedThrough || '').slice(0, 7), 'Choose an open period.')
      check(
        !db.ops.some(
          (x) =>
            x.employee === values.employee &&
            x.period === values.period &&
            (x.kind === 'payroll' ||
              (x.kind === 'payItem' &&
                !x.cancelled &&
                ['Bonus', 'Arrears', 'Deduction'].includes(x.component || ''))),
        ),
        'The period already contains pay or variable items. Reconcile manually.',
      )
      const components = ['bonus', 'arrears', 'recovery'].map(n)
      check(
        !n('already') && components.every(Number.isSafeInteger) && components.some((x) => x > 0),
        'Release only whole, new pay items.',
      )
      break
    }
    case 'M18.02':
    case 'M25.04':
    case 'M35.02':
    case 'M35.04': {
      const stock = available(sku)
      result['Free units'] = stock
      if (id === 'M18.02')
        check(
          s('start') <= day && s('end') >= day && n('new') > 0 && n('new') <= stock,
          'Check contract dates and available units.',
        )
      if (id === 'M25.04') check(n('qty') <= stock, 'Insufficient free spares.')
      if (id === 'M35.04')
        check(
          s('date') >= day && n('request') <= stock && result['Request shortfall'] === 0,
          'Unable to promise the requested units.',
        )
      break
    }
    case 'M20.05':
      check(result.Difference === 0, 'Settlement difference remains.')
      noRepeat('batch')
      break
    case 'M22.09': {
      const a = available(s('first')),
        b = available(s('second'))
      result['Free kits'] = Math.floor(Math.min(a / n('aQty'), b / n('bQty')))
      check(result['Free kits'] >= n('order') && result['Short bundles'] === 0, 'Insufficient free kits.')
      break
    }
    case 'M23.07': {
      const receipt = get(db.docs, s('purchase')).lines?.find((l) => l.id === sku)
      const sale = get(db.docs, s('sale')).lines?.find((l) => l.id === sku)
      check(
        receipt && sale && Number(receipt.received) >= n('received') && sale.qty >= n('demand'),
        'Match actual inbound and outbound lines.',
      )
      noRepeat('sale', 'purchase', 'sku')
      result.Accepted = Number(receipt.received)
      result.Ordered = sale.qty
      break
    }
    case 'M24.10':
      check(result['Capacity shortage minutes'] === 0, 'Insufficient route capacity.')
      break
    case 'M30.03': {
      const units = get(db.docs, s('purchase')).lines?.reduce((a, x) => a + Number(x.received || 0), 0)
      check(units === n('units'), 'Accepted units differ from the receipt.')
      noRepeat('purchase')
      break
    }
    case 'M35.03':
      if (values.source === 'Supplier') {
        check(
          Number.isInteger(result['Reorder point']) &&
            Number.isInteger(n('target')) &&
            n('target') >= 1 &&
            n('target') <= 999,
          'Use whole reorder points and targets up to 999.',
        )
        check(
          !get(db.products, sku).verify &&
            !db.ops.some(
              (x) =>
                x.kind === 'reorderPolicy' &&
                x.sku === sku &&
                (x.status === 'Pending' || (x.status === 'Approved' && x.from === day)),
            ),
          'Resolve conflicting policy or confirm the SKU first.',
        )
      }
      break
    case 'M39.01':
      check(String(v.due) <= s('due'), 'Review by the objective deadline.')
      break
  }
}
function release(id: string, ctx: Context, t: Ticket) {
  const { v } = ctx
  const values = get(ctx.db.ops, v.paper).values
  check(values, 'Missing source workpaper values.')
  if (id === 'M35.03' && values.source === 'Supplier') {
    const r = ctx.reorder({
      sku: values.sku,
      from: ctx.day,
      minimum: t.result['Reorder point'],
      target: values.target,
      pack: 1,
      note: t.id + ' / ' + v.paper,
    })
    t.result['Reorder request'] = r.id
  }
  if (id === 'M16.03') {
    const refs = []
    for (const [k, component] of [
      ['bonus', 'Bonus'],
      ['arrears', 'Arrears'],
      ['recovery', 'Deduction'],
    ] as const) {
      if (!Number(values[k])) continue
      refs.push(
        ctx.addPayItem({
          component,
          amount: values[k],
          employee: values.employee,
          period: values.period,
          epf: v.epf,
          etf: v.etf,
          note: t.id + ' / ' + v.paper,
        }).id,
      )
    }
    t.result['Payroll items'] = refs.join(', ')
  }
}
export const followUps: Flow[] = Object.entries(nextSteps).map(([id, step]) => {
  const def = definitionFor(id)
  return {
    id,
    name: def.name + ' follow-up',
    area: 'Workpaper actions',
    roles: def.roles,
    fields: [
      link('paper', 'Approved ' + id + ' workpaper', 'paper/' + id),
      date('due', 'Completion due'),
      text('task', 'Next action for the requester'),
      ...(id === 'M16.03'
        ? [
            choice('epf', 'Bonus and arrears · EPF', 'Include', 'Exclude'),
            choice('etf', 'Bonus and arrears · ETF', 'Include', 'Exclude'),
          ]
        : []),
    ],
    explain: step,
    calculate: (ctx) => {
      const { db, v, day } = ctx
      const paper = get(db.ops, v.paper)
      check(
        paper.requirement === id && paper.values && paper.reviewer && paper.user !== paper.reviewer,
        'Independent workpaper review required.',
      )
      check(String(v.due) >= day, 'Choose today or a later due date.')
      check(
        !tickets(db, id).some((t) => t.values.paper === v.paper && ['Approved', 'Closed'].includes(t.status)),
        'This workpaper already has a released action.',
      )
      const values = normalize(def, paper.values, db)
      const results = def.calculate(values)
      check(
        JSON.stringify(paper.results) === JSON.stringify(results),
        'Workpaper results changed. Recalculate first.',
      )
      const result: Evidence = {
        Workpaper: String(values.reference),
        Version: Number(paper.version),
        Reviewer: paper.reviewer,
      }
      for (const [k, value] of Object.entries(values)) result['Input · ' + k] = value
      for (const x of results) result[x.label] = x.value
      verifySource(id, ctx, values, result)
      return result
    },
    apply: (c, t) => release(id, c, t),
  }
})
