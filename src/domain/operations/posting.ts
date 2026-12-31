import {
  active,
  check,
  choice,
  clean,
  date,
  dated,
  distinct,
  F,
  get,
  group,
  H,
  I,
  key,
  link,
  month,
  number,
  sum,
  text,
  vnum as n,
  type DB,
  type Flow,
  type Context,
  type Ticket,
} from './model.ts'
const books = group('Finance & tax', F),
  supply = group('Fleet & warehouse', I)
export function manualAccount(db: DB, name: string) {
  check(
    !active(db, 'M08.01').some(
      (x) => x.values.mode === 'Control only' && key(x.values.account) === key(name),
    ),
    'Control accounts cannot receive manual entries.',
  )
}
function journal(ctx: Context, t: Ticket, debit: string, credit: string, amount: number) {
  const { db, u, day } = ctx
  check(
    amount > 0 && Number.isSafeInteger(amount) && day > (db.closedThrough || ''),
    'Check journal amount and date.',
  )
  db.journals.unshift({
    id: 'JV-' + t.id,
    amount,
    credit,
    debit,
    note: t.reference,
    status: 'Posted',
    date: day,
    user: t.user,
    reviewer: u.id,
    reviewed: day,
  })
}
export function unitOptions(db: DB, product: string, day: string) {
  return active(db, 'M03.05').filter(
    (t) => t.values.product === product && clean(t.values.start) <= day && clean(t.values.end) >= day,
  )
}
export function convertUnit(
  db: DB,
  v: { id: string; unit?: string; qty: number; packs?: number },
  day: string,
) {
  if (!v.unit) return {}
  const t = get(unitOptions(db, v.id, day), v.unit)
  const factor = n(t.values, 'factor'),
    packs = Number(v.packs)
  check(
    Number.isSafeInteger(packs) && packs > 0 && packs * factor === Number(v.qty) && Number(v.qty) <= 999,
    'Order packs and frozen unit quantity disagree.',
  )
  return { packaging: { id: t.id, name: t.values.label, factor, packs } }
}
export const postingFlows: Flow[] = [
  supply(
    'M03.05',
    'Purchase pack sizes',
    'Define base tyres per purchase unit. New orders store the selected conversion even after expiry.',
    [
      link('product', 'Product'),
      text('label', 'Purchase unit name'),
      number('factor', 'Tyres per pack', 2, 999),
      ...dated,
    ],
    ({ active, v }) => {
      distinct(
        active('M03.05').filter((x) => x.values.product === v.product),
        v,
        'label',
        true,
      )
      return { Unit: clean(v.label), Factor: n(v, 'factor') }
    },
  ),
  books(
    'M08.05',
    'Monthly accrual releases',
    'Approve one instalment per period with a stable total. The final instalment absorbs rounding. Approval posts an expense and accrued liability.',
    [
      text('schedule', 'Schedule ID'),
      number('total', 'Schedule total', 1),
      number('months', 'Release count', 1, 120),
      month('period', 'Release month'),
    ],
    ({ v, active, day }) => {
      const rows = active('M08.05').filter((t) => key(t.values.schedule) === key(v.schedule))
      const months = n(v, 'months'),
        total = n(v, 'total'),
        period = clean(v.period)
      check(
        day.startsWith(period) && rows.length < months && total >= months,
        'Choose the open current month for an unfinished schedule.',
      )
      check(
        rows.every(
          (x) =>
            x.values.period !== period && n(x.values, 'total') === total && n(x.values, 'months') === months,
        ),
        'Duplicate period or changed schedule.',
      )
      const previous = sum(rows, (x) => Number(x.result.Release))
      const release = rows.length === months - 1 ? total - previous : Math.floor(total / months)
      return { Release: release, Remaining: total - previous - release, Instalment: rows.length + 1 }
    },
    {
      permanent: true,
      apply: (ctx, t) => journal(ctx, t, 'Operating expenses', 'Accrued expenses', Number(t.result.Release)),
    },
  ),
  books(
    'M08.10',
    'Receivable impairment',
    'Adjust the allowance against a completed invoice. A reversal can release only the amount previously provided. Gross customer debt remains visible.',
    [
      link('sale', 'Completed invoice'),
      choice('mode', 'Decision', 'Provide', 'Release'),
      number('value', 'Allowance adjustment', 1),
    ],
    ({ v, active, db }) => {
      const d = get(db.docs, v.sale),
        open = Number(d.total) - Number(d.paid)
      const previous = sum(
        active('M08.10').filter((x) => x.values.sale === d.id),
        (x) => Number(x.result.Movement),
      )
      const delta = n(v, 'value') * (v.mode === 'Provide' ? 1 : -1)
      check(
        previous + delta >= 0 && (delta < 0 || previous + delta <= open),
        'Allowance must stay within the outstanding balance.',
      )
      return { Open: open, Movement: delta, Allowance: previous + delta }
    },
    {
      permanent: true,
      apply: (ctx, t) => {
        const delta = Number(t.result.Movement),
          loss = 'Operating expenses',
          allowance = 'Receivable allowance'
        journal(ctx, t, delta > 0 ? loss : allowance, delta > 0 ? allowance : loss, Math.abs(delta))
      },
    },
  ),
  books(
    'M08.12',
    'Overhead distribution',
    'Allocate a posted expense once between two cost centres. Assign rounding to the second centre. No duplicate expense is posted.',
    [
      link('expense', 'Recorded expense'),
      text('first', 'First centre'),
      text('second', 'Second centre'),
      number('share', 'First centre %', 1, 99),
    ],
    ({ db, v, unique }) => {
      unique('expense')
      const total = Math.abs(Number(get(db.cash, v.expense).amount))
      check(key(v.first) !== key(v.second), 'Choose two different destinations.')
      const first = Math.round((total * n(v, 'share')) / 100)
      return { Total: total, First: first, Second: total - first }
    },
    { permanent: true },
  ),
  books(
    'M09.04',
    'Withholding certificate',
    'Match evidence to an existing supplier payment. Rates are supplied for this example by the operator.',
    [
      link('transfer', 'Supplier payment', 'vendorPayment'),
      number('gross', 'Gross entitlement', 1),
      number('rate', 'Withheld basis points', 1, 9999),
      text('certificate', 'Certificate ID'),
      text('remittance', 'Remittance ID'),
    ],
    ({ db, v, unique }) => {
      unique('transfer')
      unique('certificate')
      const paid = -Number(get(db.cash, v.transfer).amount),
        gross = n(v, 'gross'),
        tax = Math.round((gross * n(v, 'rate')) / 10000)
      check(tax > 0 && gross - tax === paid, 'Net payment differs from certificate.')
      return { Gross: gross, Withheld: tax, Net: paid }
    },
  ),
  books(
    'M11.03',
    'Purchase budget transfer',
    'Transfer only uncommitted budget between approved centres for the same open month. The total budget stays fixed.',
    [
      link('from', 'Source budget', 'purchaseBudget'),
      link('to', 'Destination budget', 'purchaseBudget'),
      number('amount', 'Budget transfer', 1),
    ],
    ({ db, v, day }) => {
      const a = get(db.ops, v.from),
        b = get(db.ops, v.to)
      check(
        a.period &&
          a.period >= day.slice(0, 7) &&
          a.period === b.period &&
          a.centre !== b.centre &&
          a.status === 'Approved' &&
          b.status === 'Approved',
        'Choose approved budgets for different centres in one open month.',
      )
      const used = sum(
        db.docs.filter(
          (x) =>
            x.type === 'Purchase' &&
            !['Draft', 'Cancelled'].includes(x.status || '') &&
            (x.orderedOn || x.date || '').startsWith(a.period || '') &&
            (x.costCentre || 'Operations') === a.centre,
        ),
        (x) => x.total || 0,
      )
      const source = Number(a.ceiling) - n(v, 'amount')
      check(source >= used, 'Insufficient uncommitted budget.')
      return { Source: source, Destination: Number(b.ceiling) + n(v, 'amount'), Committed: used }
    },
    {
      permanent: true,
      apply: ({ db, v }, t) => {
        get(db.ops, v.from).ceiling = Number(t.result.Source)
        get(db.ops, v.to).ceiling = Number(t.result.Destination)
      },
    },
  ),
  books(
    'M13.02',
    'Mileage reimbursement',
    'Approve a verified trip receipt once. Approval records the demo expense and bank reimbursement.',
    [
      link('employee', 'Employee'),
      date('travel', 'Travel date'),
      text('receipt', 'Unique receipt reference'),
      number('km', 'Distance km', 1, 5000),
      number('unit', 'Rate per km', 1, 10000),
      number('extra', 'Other receipted costs', 0, 10000000),
    ],
    ({ v, day, unique }) => {
      unique('receipt')
      check(clean(v.travel) <= day, 'Future travel cannot be reimbursed.')
      return { Distance: n(v, 'km'), Reimburse: n(v, 'km') * n(v, 'unit') + n(v, 'extra') }
    },
    {
      roles: [...H, ...F],
      permanent: true,
      apply: ({ cash, u }, t) => {
        check(u.role === 'Manager' || u.role === 'Accounts', 'An Accounts or Manager decision is required.')
        cash(-Number(t.result.Reimburse), 'Expense', t.id, 'Bank transfer', 'Mileage · ' + t.reference)
      },
    },
  ),
  supply(
    'M23.02',
    'Handling unit putaway',
    'Place a complete depot batch into a reviewed storage bin after quantity, weight and volume checks.',
    [
      link('batch', 'Batch'),
      link('destination', 'Approved bin', 'warehouseBin'),
      text('unit', 'Handling unit ID'),
      number('kg', 'Load kg', 1),
      number('capacity', 'Maximum kg', 1),
      number('litres', 'Volume litres', 1),
      number('volume', 'Volume limit litres', 1),
    ],
    ({ v, db, active, unique }) => {
      unique('unit')
      unique('batch')
      const lot = get(db.batches, v.batch),
        dest = get(db.ops, v.destination)
      check(
        lot.depot && !lot.shop && !lot.recall && !lot.qualityHold && lot.binPurpose !== 'Quarantine',
        'Only a released depot batch may be assigned.',
      )
      check(
        dest.status === 'Approved' && dest.purpose === 'Storage' && dest.code,
        'Select an approved storage location.',
      )
      const used = sum(
        db.batches.filter((x) => x.bin === dest.code && x.id !== lot.id),
        (x) => Number(x.depot),
      )
      check(used + lot.depot <= Number(dest.capacity), 'Bin unit capacity exceeded.')
      const previous = active('M23.02').filter(
        (x) =>
          x.values.destination === dest.id &&
          db.batches.some((l) => l.id === x.values.batch && l.bin === dest.code && l.depot),
      )
      check(
        previous.every((x) => x.values.capacity === v.capacity && x.values.volume === v.volume),
        'Confirm the existing bin limits.',
      )
      const kg = n(v, 'kg') + sum(previous, (x) => n(x.values, 'kg')),
        litres = n(v, 'litres') + sum(previous, (x) => n(x.values, 'litres'))
      check(kg <= n(v, 'capacity') && litres <= n(v, 'volume'), 'Weight or volume capacity exceeded.')
      return { Bin: dest.code, Units: lot.depot, Kg: kg, Litres: litres }
    },
    {
      apply: ({ db, v }, t) =>
        Object.assign(get(db.batches, v.batch), { bin: t.result.Bin, binPurpose: 'Storage' }),
    },
  ),
]
