import {
  clean,
  check,
  choice,
  dated,
  distinct,
  F,
  get,
  group,
  H,
  link,
  memo,
  month,
  number,
  sum,
  text,
  vnum as n,
  type Flow,
  type DB,
  type Fields,
} from './model.ts'
const finance = group('Finance & tax', F),
  people = group('People & pay', H)
const employee = link('employee', 'Employee'),
  period = month('period', 'Payroll month')
const rate = (key: string, label: string) => number(key, label + ' · basis points', 0, 10000)
const basis = (amount: number, rate: number) => Math.round((amount * rate) / 10000)
function pays(db: DB, v: Fields) {
  const items = db.ops.filter(
    (x) =>
      x.kind === 'payroll' &&
      x.employee === v.employee &&
      String(x.period).startsWith(v.period || v.year || ''),
  )
  check(items.length, 'No posted payroll for this employee and period.')
  return items
}
export const financeFlows: Flow[] = [
  finance(
    'M08.01',
    'Account hierarchy',
    'Group ledger accounts and lock control accounts against manual journals.',
    [
      text('account', 'Ledger account name'),
      choice('parent', 'Parent', 'Assets', 'Liabilities', 'Income', 'Expenses', 'Equity'),
      choice('mode', 'Posting', 'Control only', 'Manual journal'),
    ],
    ({ unique, v }) => {
      unique('account')
      check(
        ![
          'Trade payables',
          'Inventory',
          'Trade receivables',
          'Payroll payable',
          'Output tax',
          'Input tax',
          'Cash & bank',
        ].some((a) => a.toLowerCase() === clean(v.account).toLowerCase()) || v.mode === 'Control only',
        'Control accounts must remain restricted.',
      )
      return { Group: clean(v.parent), Rule: clean(v.mode) }
    },
  ),
  finance(
    'M08.07',
    'Reciprocal balances',
    'Reconcile both company references before proposing an elimination. Source books stay separate.',
    [
      text('company', 'Counterparty company'),
      month('period', 'Close month'),
      number('due', 'Due from', 1),
      number('owed', 'Corresponding due to', 1),
      text('other', 'Counterparty reference'),
    ],
    ({ v, unique }) => {
      unique('other')
      check(n(v, 'due') === n(v, 'owed'), 'Resolve the reciprocal balance difference.')
      return { 'Elimination LKR': n(v, 'due') }
    },
  ),
  finance(
    'M09.01',
    'Tax registration',
    'Register non-overlapping tax applicability periods before preparing returns. Use fictional references.',
    [
      choice('tax', 'Tax', 'VAT', 'SSCL', 'SVAT', 'Other'),
      text('registration', 'Registration or exception reference'),
      choice('scope', 'Treatment', 'Registered', 'Exempt'),
      ...dated,
    ],
    ({ active, v }) => {
      distinct(active('M09.01'), v, 'tax', true)
      return { Treatment: clean(v.scope), Through: clean(v.end) }
    },
  ),
  finance(
    'M09.06',
    'Tax return reconciliation',
    'Compare the filing amount with the posted tax register and the selected registration. No external filing.',
    [
      link('registration', 'Approved registration', 'M09.01'),
      ...dated,
      number('declared', 'Declared payable'),
      number('credit', 'Declared credit'),
      text('receipt', 'Filing acknowledgement'),
    ],
    ({ active, v, day, tax, unique }) => {
      const reg = get(active('M09.01'), v.registration).values
      check(
        reg.scope === 'Registered' &&
          clean(reg.start) <= clean(v.start) &&
          clean(reg.end) >= clean(v.end) &&
          clean(v.end) <= day,
        'Check registration, dates and filing period.',
      )
      unique('receipt')
      distinct(active('M09.06'), v, 'registration', true)
      const rows = tax(clean(v.start), clean(v.end)).filter((x) => x.code === reg.tax)
      const paid = sum(
          rows.filter((x) => x.kind === 'Input'),
          (x) => x.amount,
        ),
        owed = sum(
          rows.filter((x) => x.kind !== 'Input'),
          (x) => x.amount,
        )
      check(
        n(v, 'declared') === Math.max(owed - paid, 0) && n(v, 'credit') === Math.max(paid - owed, 0),
        'Register totals differ. Payable ' +
          Math.max(owed - paid, 0) +
          ', credit ' +
          Math.max(paid - owed, 0) +
          '.',
      )
      return { 'Source rows': rows.length, 'Output / levy': owed, Input: paid, 'Net LKR': owed - paid }
    },
    { permanent: true },
  ),
  finance(
    'M09.07',
    'Amendment & payment',
    'Append a correction and reconcile bank evidence without rewriting the original return.',
    [
      link('filing', 'Approved return', 'M09.06'),
      number('increase', 'Increase'),
      number('decrease', 'Decrease'),
      number('paid', 'Net settlement'),
      text('receipt', 'Settlement reference'),
      memo('reason', 'Reason and approval evidence'),
    ],
    ({ active, v, unique }) => {
      unique('receipt')
      check(!(n(v, 'increase') && n(v, 'decrease')), 'Use one correction direction.')
      const original = Number(get(active('M09.06'), v.filing).result['Net LKR'])
      const before = active('M09.07').find((x) => x.values.filing === v.filing)
      const balance =
        Number(before?.result['Carried balance'] ?? original) + n(v, 'increase') - n(v, 'decrease')
      check(n(v, 'paid') <= Math.max(0, balance), 'Payment exceeds corrected balance.')
      return { Original: original, Adjusted: balance, 'Carried balance': balance - n(v, 'paid') }
    },
    { permanent: true },
  ),
  finance(
    'M12.04',
    'Lease schedule',
    'Calculate reducing principal, interest and the last instalment. Use the contractual monthly rate.',
    [
      text('asset', 'Asset reference'),
      month('period', 'Start month'),
      number('principal', 'Opening liability', 1),
      rate('rate', 'Monthly interest'),
      number('instalment', 'Regular payment', 1),
      number('months', 'Periods', 1, 360),
    ],
    ({ v, unique }) => {
      unique('asset')
      let balance = n(v, 'principal'),
        interest = 0,
        last = 0
      for (let i = 1; i <= n(v, 'months'); i++) {
        const charge = basis(balance, n(v, 'rate'))
        interest += charge
        last = i === n(v, 'months') ? balance + charge : n(v, 'instalment')
        check(last > charge && last <= balance + charge, 'Instalment does not amortize across this term.')
        balance += charge - last
      }
      return { Interest: interest, 'Final payment': last, 'Closing balance': balance }
    },
  ),
  people(
    'M14.11',
    'Restricted personnel case',
    'Record only a case code. The respondent cannot open or review this case. Do not enter names or statements.',
    [
      text('respondent', 'Respondent login ID'),
      choice('category', 'Type', 'Grievance', 'Discipline'),
      text('file', 'Restricted file reference'),
      ...dated,
    ],
    ({ u, v, unique }) => {
      check(clean(v.respondent).toLowerCase() !== u.id.toLowerCase(), 'A respondent cannot handle the case.')
      unique('file')
      return { Type: clean(v.category), Deadline: clean(v.end) }
    },
  ),
  people(
    'M14.12',
    'Succession shortlist',
    'Nominate an employed colleague and review readiness before the decision date.',
    [
      employee,
      text('position', 'Position'),
      choice('readiness', 'Readiness', 'Ready', 'Development', 'Long term'),
      ...dated,
    ],
    ({ active, v }) => {
      distinct(
        active('M14.12').filter((x) => x.values.position === v.position),
        v,
        'employee',
        true,
      )
      return { Position: clean(v.position), Readiness: clean(v.readiness) }
    },
  ),
  people(
    'M14.14',
    'Benefit election',
    'Review the covered count and employee cost. This does not change past payslips.',
    [
      employee,
      text('plan', 'Plan'),
      number('count', 'Dependent count', 0, 20),
      number('fee', 'Monthly amount per person'),
      rate('share', 'Employee share'),
      ...dated,
    ],
    ({ v, active }) => {
      distinct(
        active('M14.14').filter((x) => x.values.plan === v.plan),
        v,
        'employee',
        true,
      )
      const gross = (1 + n(v, 'count')) * n(v, 'fee'),
        deduction = basis(gross, n(v, 'share'))
      return { 'Monthly deduction': deduction, 'Employer contribution': gross - deduction }
    },
  ),
  people(
    'M16.04',
    'APIT assessment',
    'Check posted payroll against a user-supplied assessment band. No statutory rates are assumed.',
    [
      employee,
      period,
      number('exempt', 'Exempt amount'),
      number('fixed', 'Prior band tax'),
      rate('rate', 'Marginal rate'),
      text('rule', 'Rule version'),
    ],
    ({ db, active, v }) => {
      distinct(
        active('M16.04').filter((x) => x.values.period === v.period),
        v,
        'employee',
      )
      const payments = pays(db, v),
        gross = sum(payments, (x) => x.gross || 0),
        posted = sum(payments, (x) => x.apit || 0)
      const expected = n(v, 'fixed') + basis(Math.max(0, gross - n(v, 'exempt')), n(v, 'rate'))
      return { Gross: gross, Expected: expected, Posted: posted, 'Review difference': expected - posted }
    },
    { roles: [...H, ...F] },
  ),
  people(
    'M16.05',
    'EPF & ETF reconciliation',
    'Compare approved payroll contributions with employee and employer schedules.',
    [
      employee,
      period,
      number('staff', 'Employee EPF'),
      number('employer', 'Employer EPF'),
      number('etf', 'Employer ETF'),
    ],
    ({ db, v, active }) => {
      distinct(
        active('M16.05').filter((x) => x.values.period === v.period),
        v,
        'employee',
      )
      const rows = pays(db, v),
        staff = sum(rows, (x) => x.staffEPF || 0),
        employer = sum(rows, (x) => x.employerEPF || 0),
        etf = sum(rows, (x) => x.employerETF || 0)
      check(
        staff === n(v, 'staff') && employer === n(v, 'employer') && etf === n(v, 'etf'),
        'Schedules differ from posted payroll.',
      )
      return { EPF: staff + employer, ETF: etf, Total: staff + employer + etf }
    },
    { roles: [...H, ...F] },
  ),
  people(
    'M16.08',
    'Final settlement',
    'Review recovery and separately approved eligibility. Use the agreed amount for each qualifying service year.',
    [
      link('employee', 'Former employee', 'leaver'),
      choice('eligible', 'Eligibility', 'Eligible', 'Ineligible'),
      number('years', 'Approved years', 0, 100),
      number('unit', 'Amount per year'),
      number('final', 'Unpaid salary'),
      number('recovery', 'Approved recoveries'),
      text('authority', 'Decision reference'),
    ],
    ({ db, v, unique }) => {
      unique('employee')
      const outstanding = db.ops.filter(
        (x) => x.kind === 'staffFile' && x.employee === v.employee && !('closed' in x && x.closed),
      ).length
      const gratuity = v.eligible === 'Eligible' ? n(v, 'unit') * n(v, 'years') : 0
      check(gratuity > 0 || v.eligible === 'Ineligible', 'Confirm years and benefit basis.')
      const due = gratuity + n(v, 'final') - n(v, 'recovery')
      check(!outstanding && due >= 0, 'Resolve open tasks and disputed recoveries before settlement.')
      return { Gratuity: gratuity, 'Net due': due }
    },
    { roles: [...H, ...F], permanent: true },
  ),
  people(
    'M16.09',
    'Remittance receipt',
    'Match a recorded fund payment to independent acknowledgement evidence.',
    [
      link('remittance', 'Posted remittance'),
      number('paid', 'Acknowledged amount', 1),
      text('receipt', 'External receipt'),
    ],
    ({ db, v, unique }) => {
      unique('receipt')
      unique('remittance')
      const payment = get(db.ops, v.remittance)
      check(payment.amount === n(v, 'paid'), 'Acknowledgement differs from remittance.')
      return { Period: clean(payment.period), Paid: payment.amount }
    },
    { roles: [...F, ...H], permanent: true },
  ),
  people(
    'M16.10',
    'Employee annual statement',
    'Aggregate one employee’s posted salary, tax and contributions. Never combines employees in the output.',
    [employee, number('year', 'Payroll year', 2000, 2100), number('declared', 'Statement gross')],
    ({ db, v, active }) => {
      distinct(
        active('M16.10').filter((x) => x.values.year === v.year),
        v,
        'employee',
      )
      const rows = pays(db, v),
        gross = sum(rows, (x) => x.gross || 0)
      check(gross === n(v, 'declared'), 'Statement does not agree to payroll.')
      return {
        Periods: rows.length,
        Gross: gross,
        Net: sum(rows, (x) => x.net || 0),
        APIT: sum(rows, (x) => x.apit || 0),
        EPF: sum(rows, (x) => (x.staffEPF || 0) + (x.employerEPF || 0)),
        ETF: sum(rows, (x) => x.employerETF || 0),
      }
    },
    { roles: [...F, ...H] },
  ),
]
