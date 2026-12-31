// Local planning and approval workpapers. No posting, payroll calculation, bank transmission, or server claims.
export type Role = 'Manager' | 'Accounts' | 'Inventory' | 'Sales' | 'HR'
export type Source = 'product' | 'supplier' | 'customer' | 'employee' | 'sale' | 'purchase' | 'vehicle'
export type Input = string | number
export type Values = Record<string, Input>
export type Field = {
  key: string
  label: string
  kind: 'text' | 'number' | 'date' | 'choice' | 'source'
  min?: number
  max?: number
  options?: string[]
  source?: Source
}
export type Result = { label: string; value: number | string }
export type Definition = {
  id: string
  group: string
  name: string
  roles: Role[]
  fields: Field[]
  calculate: (v: Values) => Result[]
  note: string
}
const t = (key: string, label: string): Field => ({ key, label, kind: 'text' })
const n = (key: string, label: string, min = 0, max = 1e10): Field => ({
  key,
  label,
  kind: 'number',
  min,
  max,
})
const d = (key: string, label: string): Field => ({ key, label, kind: 'date' })
const e = (key: string, label: string, options: string[]): Field => ({ key, label, kind: 'choice', options })
const r = (key: string, label: string, source: Source): Field => ({ key, label, kind: 'source', source })
const no = (v: Values, k: string): number => Number(v[k])
const str = (v: Values, k: string): string => String(v[k])
const round = (x: number): number => Math.round(x * 100) / 100
const result = (label: string, value: number | string): Result => ({
  label,
  value: typeof value === 'number' ? round(value) : value,
})
export const guard = (condition: unknown, message: string): void => {
  if (!condition) throw Error(message)
}
const range = (v: Values, a: string, b: string) =>
  guard(str(v, a) <= str(v, b), 'End date must not precede start date.')
const days = (v: Values, a: string, b: string) => {
  range(v, a, b)
  return (Date.parse(str(v, b)) - Date.parse(str(v, a))) / 86400000 + 1
}
const pct = (v: Values, a: string, b: string) => (no(v, a) * no(v, b)) / 100
const le = (v: Values, a: string, b: string) =>
  guard(no(v, a) <= no(v, b), 'Value exceeds the available limit.')
const f: Role[] = ['Accounts'],
  i: Role[] = ['Inventory'],
  s: Role[] = ['Sales'],
  h: Role[] = ['HR'],
  m: Role[] = [],
  fi: Role[] = ['Accounts', 'Inventory'],
  fs: Role[] = ['Accounts', 'Sales']
const def = (
  id: string,
  group: string,
  name: string,
  roles: Role[],
  fields: Field[],
  calculate: Definition['calculate'],
  note: string,
): Definition => ({
  id,
  group,
  name,
  roles,
  fields: [t('reference', 'Unique workpaper reference'), ...fields],
  calculate,
  note,
})
export const definitions: Definition[] = [
  def(
    'M03.02',
    'Master data',
    'Cost centre allocation',
    f,
    [
      t('centre', 'Cost centre'),
      t('cost', 'Cost pool'),
      n('amount', 'Cost pool (LKR)'),
      n('a', 'Primary allocation %', 0, 100),
      n('b', 'Secondary allocation %', 0, 100),
      n('c', 'Other allocation %', 0, 100),
      d('start', 'Effective from'),
      d('end', 'Effective until'),
    ],
    (v) => {
      range(v, 'start', 'end')
      guard(Math.abs(no(v, 'a') + no(v, 'b') + no(v, 'c') - 100) < 0.000001, 'Allocation must total 100%.')
      return [
        result('Primary LKR', pct(v, 'amount', 'a')),
        result('Secondary LKR', pct(v, 'amount', 'b')),
        result('Other LKR', pct(v, 'amount', 'c')),
      ]
    },
    'Allocation workpaper; does not create cost centres or post journals.',
  ),
  def(
    'M03.05',
    'Master data',
    'Unit conversion',
    i,
    [
      r('sku', 'Tyre', 'product'),
      t('source', 'Source unit'),
      t('target', 'Target unit'),
      n('factor', 'Target units per source unit', 0.000001, 1e6),
      n('quantity', 'Source quantity', 0.000001, 1e6),
      d('start', 'From'),
      d('end', 'Until'),
    ],
    (v) => {
      range(v, 'start', 'end')
      guard(str(v, 'source').toLowerCase() !== str(v, 'target').toLowerCase(), 'Select different units.')
      return [result('Converted quantity', no(v, 'factor') * no(v, 'quantity'))]
    },
    'Preview a product-specific conversion. Does not alter historical quantities.',
  ),
  def(
    'M03.06',
    'Master data',
    'Calendar exception',
    h,
    [
      t('calendar', 'Calendar'),
      d('start', 'Starts'),
      d('end', 'Ends'),
      e('kind', 'Exception', ['Public holiday', 'Company holiday', 'Special working day']),
      n('hours', 'Working hours per day', 0, 24),
    ],
    (v) => {
      const duration = days(v, 'start', 'end')
      guard(str(v, 'kind') === 'Special working day' || no(v, 'hours') === 0, 'Holiday hours must be zero.')
      return [result('Days affected', duration), result('Working hours', duration * no(v, 'hours'))]
    },
    'Proposed calendar exception; statutory holidays must be independently verified.',
  ),
  def(
    'M03.08',
    'Master data',
    'Exchange-rate workpaper',
    f,
    [
      t('currency', 'ISO currency'),
      d('on', 'Rate date'),
      n('foreign', 'Foreign currency amount'),
      n('rate', 'LKR per currency unit', 0.000001, 1e6),
      t('source', 'Published rate reference'),
    ],
    (v) => {
      guard(
        /^[A-Z]{3}$/.test(str(v, 'currency')) && str(v, 'currency') !== 'LKR',
        'Enter a non-LKR ISO currency code.',
      )
      return [result('LKR equivalent', no(v, 'foreign') * no(v, 'rate'))]
    },
    'Manual rate workpaper; no external rate feed or posting.',
  ),
  def(
    'M04.03',
    'Governance',
    'Delegation proposal',
    m,
    [
      t('delegator', 'Delegator demo identifier'),
      t('delegate', 'Delegate demo identifier'),
      e('scope', 'Scope', ['Purchase review', 'Sales review', 'Expense review', 'HR review']),
      d('start', 'From'),
      d('end', 'Until'),
      n('limit', 'Maximum LKR', 1),
    ],
    (v) => {
      guard(str(v, 'delegator') !== str(v, 'delegate'), 'Delegation to self is invalid.')
      return [result('Delegation days', days(v, 'start', 'end'))]
    },
    'Review a proposed delegation only. It does not grant permissions.',
  ),
  def(
    'M04.04',
    'Governance',
    'Escalation timetable',
    m,
    [
      t('policy', 'Policy reference'),
      d('start', 'Submitted date'),
      d('due', 'First response due'),
      d('escalation', 'Escalation due'),
      t('owner', 'Response owner'),
    ],
    (v) => {
      range(v, 'start', 'due')
      range(v, 'due', 'escalation')
      return [
        result('Response window (days)', days(v, 'start', 'due')),
        result('Escalation window (days)', days(v, 'due', 'escalation')),
      ]
    },
    'Manual escalation workpaper; no outbound scheduler.',
  ),
  def(
    'M08.05',
    'Finance',
    'Accrual and prepayment schedule',
    f,
    [
      e('method', 'Type', ['Accrual', 'Prepayment']),
      n('amount', 'Total amount (LKR)', 1),
      n('months', 'Months', 1, 120),
      n('elapsed', 'Completed months', 0, 120),
      d('start', 'Starts'),
    ],
    (v) => {
      le(v, 'elapsed', 'months')
      guard(Number.isInteger(no(v, 'months')) && Number.isInteger(no(v, 'elapsed')), 'Use whole months.')
      return [
        result('Periodic amount', no(v, 'amount') / no(v, 'months')),
        result('Recognized to date', (no(v, 'amount') * no(v, 'elapsed')) / no(v, 'months')),
        result('Remaining amount', no(v, 'amount') * (1 - no(v, 'elapsed') / no(v, 'months'))),
      ]
    },
    'Straight-line scenario, no GL posting.',
  ),
  def(
    'M08.06',
    'Finance',
    'Foreign currency revaluation',
    f,
    [
      t('account', 'Foreign balance reference'),
      n('foreign', 'Foreign currency balance', -1e10),
      n('book', 'Book rate', 0.000001, 1e6),
      n('closing', 'Closing rate', 0.000001, 1e6),
      d('on', 'Revaluation date'),
    ],
    (v) => [
      result('Carrying LKR', no(v, 'foreign') * no(v, 'book')),
      result('Closing LKR', no(v, 'foreign') * no(v, 'closing')),
      result('Unrealized difference', no(v, 'foreign') * (no(v, 'closing') - no(v, 'book'))),
    ],
    'Review delta; does not create FX journal.',
  ),
  def(
    'M08.10',
    'Finance',
    'Impairment workpaper',
    f,
    [
      t('asset', 'Balance or asset reference'),
      n('carrying', 'Carrying value LKR'),
      n('recoverable', 'Recoverable value LKR'),
      t('method', 'Assessment evidence'),
    ],
    (v) => [
      result('Proposed impairment LKR', Math.max(0, no(v, 'carrying') - no(v, 'recoverable'))),
      result('Remaining carrying value', Math.min(no(v, 'carrying'), no(v, 'recoverable'))),
    ],
    'Independent proposal only.',
  ),
  def(
    'M08.11',
    'Finance',
    'Revenue recognition schedule',
    f,
    [
      r('sale', 'Sale', 'sale'),
      n('contract', 'Contract amount'),
      n('total', 'Total units', 1),
      n('done', 'Accepted units'),
      n('recognized', 'Previously recognized'),
    ],
    (v) => {
      le(v, 'done', 'total')
      const entitled = (no(v, 'contract') * no(v, 'done')) / no(v, 'total')
      guard(no(v, 'recognized') <= entitled, 'Prior recognition exceeds earned amount.')
      return [
        result('Earned revenue', entitled),
        result('Incremental recognition', entitled - no(v, 'recognized')),
        result('Deferred amount', no(v, 'contract') - entitled),
      ]
    },
    'Progress-based scenario; not a change to issued invoices.',
  ),
  def(
    'M08.12',
    'Finance',
    'Overhead allocation',
    f,
    [
      n('pool', 'Cost pool LKR'),
      n('total', 'Total cost-driver units', 1),
      n('used', 'Department units'),
      t('department', 'Department'),
    ],
    (v) => {
      le(v, 'used', 'total')
      return [
        result('Driver rate', no(v, 'pool') / no(v, 'total')),
        result('Department share', (no(v, 'pool') * no(v, 'used')) / no(v, 'total')),
      ]
    },
    'Scenario; does not post allocations.',
  ),
  def(
    'M09.03',
    'Tax workpapers',
    'SSCL assessment worksheet',
    f,
    [
      d('start', 'Period from'),
      d('end', 'Period until'),
      n('gross', 'Gross assessed turnover'),
      n('exclude', 'Reviewed exclusions'),
      n('base', 'Explicit assessable share %', 0, 100),
      n('rate', 'Client-verified rate %', 0, 100),
      n('paid', 'Payments recorded'),
    ],
    (v) => {
      range(v, 'start', 'end')
      le(v, 'exclude', 'gross')
      const base = ((no(v, 'gross') - no(v, 'exclude')) * no(v, 'base')) / 100,
        tax = (base * no(v, 'rate')) / 100
      return [
        result('Scenario assessable turnover', base),
        result('Scenario levy', tax),
        result('Scenario net due', tax - no(v, 'paid')),
      ]
    },
    'No statutory default rates or live filing; obtain professional confirmation.',
  ),
  def(
    'M09.04',
    'Tax workpapers',
    'Withholding worksheet',
    f,
    [
      r('supplier', 'Supplier', 'supplier'),
      n('gross', 'Eligible gross amount'),
      n('rate', 'Client-verified rate %', 0, 100),
      t('certificate', 'Certificate evidence reference'),
    ],
    (v) => [
      result('Scenario withholding', pct(v, 'gross', 'rate')),
      result('Net payment', no(v, 'gross') - pct(v, 'gross', 'rate')),
    ],
    'Manual calculation only; no official certificate generation.',
  ),
  def(
    'M09.05',
    'Tax workpapers',
    'Income tax estimate',
    f,
    [
      n('income', 'Accounting income', -1e10),
      n('addback', 'Reviewed additions'),
      n('deduction', 'Reviewed deductions'),
      n('loss', 'Eligible losses'),
      n('rate', 'Client-verified rate %', 0, 100),
      n('prepaid', 'Payments / credits'),
    ],
    (v) => {
      const base = Math.max(0, no(v, 'income') + no(v, 'addback') - no(v, 'deduction') - no(v, 'loss'))
      return [
        result('Scenario taxable income', base),
        result('Scenario tax estimate', (base * no(v, 'rate')) / 100),
        result('Scenario net payable', (base * no(v, 'rate')) / 100 - no(v, 'prepaid')),
      ]
    },
    'Not tax advice, statutory assessment or filing.',
  ),
  def(
    'M10.06',
    'Treasury',
    'Loan financing comparison',
    f,
    [
      t('lender', 'Lender label'),
      n('principal', 'Principal LKR', 1),
      n('rate', 'Annual simple rate %', 0, 100),
      n('months', 'Term months', 1, 600),
      n('fee', 'Upfront charges'),
    ],
    (v) => {
      const interest = (((no(v, 'principal') * no(v, 'rate')) / 100) * no(v, 'months')) / 12
      return [
        result('Simple interest estimate', interest),
        result('Total cash cost', interest + no(v, 'fee')),
        result('Total repayment estimate', no(v, 'principal') + interest + no(v, 'fee')),
      ]
    },
    'Simple-interest comparison, not a lender amortization schedule.',
  ),
  def(
    'M10.09',
    'Treasury',
    'Bank guarantee expiry',
    f,
    [
      r('supplier', 'Counterparty', 'supplier'),
      n('amount', 'Guarantee value', 1),
      d('start', 'Issued'),
      d('end', 'Expiry'),
      d('claim', 'Claim deadline'),
      t('bank', 'Bank label'),
    ],
    (v) => {
      range(v, 'start', 'end')
      range(v, 'end', 'claim')
      return [
        result('Validity days', days(v, 'start', 'end')),
        result('Claim window days', days(v, 'end', 'claim')),
      ]
    },
    'Metadata only; no live bank commitment.',
  ),
  def(
    'M11.03',
    'Budgeting',
    'Budget transfer and forecast',
    f,
    [
      t('from', 'Source budget'),
      t('to', 'Destination budget'),
      n('source', 'Available source balance'),
      n('transfer', 'Transfer out', 1),
      n('incoming', 'Transfer in', 1),
      n('forecast', 'Projected actual'),
    ],
    (v) => {
      guard(str(v, 'from') !== str(v, 'to'), 'Choose different budgets.')
      guard(no(v, 'transfer') === no(v, 'incoming'), 'Transfers must net to zero.')
      le(v, 'transfer', 'source')
      return [
        result('Source after scenario', no(v, 'source') - no(v, 'transfer')),
        result('Destination forecast variance', no(v, 'incoming') - no(v, 'forecast')),
      ]
    },
    'Approval is not spending authority; live commitment budget stays unchanged.',
  ),
  def(
    'M11.04',
    'Budgeting',
    'Rolling scenario',
    f,
    [
      n('cash', 'Opening cash', -1e10),
      n('receipts', 'Base receipts'),
      n('outflow', 'Base outflow'),
      n('growth', 'Receipt change %', -100, 500),
      n('inflation', 'Cost change %', -100, 500),
    ],
    (v) => [
      result('Base closing cash', no(v, 'cash') + no(v, 'receipts') - no(v, 'outflow')),
      result(
        'Scenario closing cash',
        no(v, 'cash') +
          no(v, 'receipts') * (1 + no(v, 'growth') / 100) -
          no(v, 'outflow') * (1 + no(v, 'inflation') / 100),
      ),
    ],
    'Does not modify approved budgets.',
  ),
  def(
    'M12.01',
    'Fixed assets',
    'Capitalization workpaper',
    fi,
    [
      t('asset', 'Asset tag'),
      n('price', 'Purchase price'),
      n('direct', 'Direct capitalizable costs'),
      n('discount', 'Discount'),
      n('residual', 'Residual value'),
      d('inservice', 'In-service date'),
    ],
    (v) => {
      const cost = no(v, 'price') + no(v, 'direct') - no(v, 'discount')
      guard(cost > 0 && no(v, 'residual') <= cost, 'Invalid asset cost or residual.')
      return [result('Capitalized basis', cost), result('Depreciable basis', cost - no(v, 'residual'))]
    },
    'Proposed asset basis, not posted asset register.',
  ),
  def(
    'M12.02',
    'Fixed assets',
    'Straight-line depreciation',
    f,
    [
      t('asset', 'Asset/book reference'),
      n('basis', 'Approved basis'),
      n('residual', 'Residual floor'),
      n('life', 'Useful life months', 1, 600),
      n('accumulated', 'Prior accumulated charges'),
      d('period', 'Period start'),
    ],
    (v) => {
      le(v, 'residual', 'basis')
      const base = no(v, 'basis') - no(v, 'residual')
      guard(no(v, 'accumulated') <= base, 'Prior charges exceed depreciable basis.')
      const charge = Math.min(base / no(v, 'life'), base - no(v, 'accumulated'))
      return [
        result('Proposed period charge', charge),
        result('Closing net book value', no(v, 'basis') - no(v, 'accumulated') - charge),
      ]
    },
    'Straight-line preview only; no GL posting.',
  ),
  def(
    'M12.05',
    'Fixed assets',
    'Disposal comparison',
    f,
    [
      t('asset', 'Asset reference'),
      n('book', 'Net book value'),
      n('proceeds', 'Proceeds'),
      n('cost', 'Disposal costs'),
    ],
    (v) => [
      result('Net proceeds', no(v, 'proceeds') - no(v, 'cost')),
      result('Scenario gain / loss', no(v, 'proceeds') - no(v, 'cost') - no(v, 'book')),
    ],
    'No asset disposal is executed.',
  ),
  def(
    'M13.01',
    'Employee expenses',
    'Travel advance',
    h,
    [
      r('employee', 'Employee', 'employee'),
      d('start', 'Departure'),
      d('end', 'Return'),
      n('daily', 'Per diem per day'),
      n('travel', 'Estimated travel'),
      n('advance', 'Requested advance'),
    ],
    (v) => {
      const estimate = days(v, 'start', 'end') * no(v, 'daily') + no(v, 'travel')
      guard(no(v, 'advance') <= estimate, 'Advance exceeds estimate.')
      return [result('Travel budget', estimate), result('Unfunded estimate', estimate - no(v, 'advance'))]
    },
    'Manual proposal; no employee cash payment.',
  ),
  def(
    'M13.02',
    'Employee expenses',
    'Mileage and receipts',
    h,
    [
      r('employee', 'Employee', 'employee'),
      n('start', 'Opening odometer KM'),
      n('end', 'Closing odometer KM'),
      n('rate', 'Approved LKR per KM'),
      n('receipt', 'Receipt total'),
      n('cap', 'Claim ceiling'),
      t('evidence', 'Receipt evidence reference'),
    ],
    (v) => {
      le(v, 'start', 'end')
      const claim = (no(v, 'end') - no(v, 'start')) * no(v, 'rate') + no(v, 'receipt')
      guard(claim <= no(v, 'cap'), 'Claim exceeds ceiling.')
      return [result('Distance KM', no(v, 'end') - no(v, 'start')), result('Proposed claim', claim)]
    },
    'Claim workpaper; original expense/payroll posting unchanged.',
  ),
  def(
    'M13.03',
    'Employee expenses',
    'Advance settlement',
    f,
    [
      r('employee', 'Employee', 'employee'),
      n('advance', 'Advance received'),
      n('actual', 'Approved expense'),
      n('refund', 'Cash already returned'),
      n('reimbursed', 'Already reimbursed'),
    ],
    (v) => {
      const net = no(v, 'actual') - no(v, 'advance') + no(v, 'refund') - no(v, 'reimbursed')
      return [
        result('Reimburse employee', Math.max(0, net)),
        result('Recover from employee', Math.max(0, -net)),
      ]
    },
    'Review balance; no automatic recovery from salary.',
  ),
  def(
    'M13.04',
    'Employee expenses',
    'Corporate card reconciliation',
    f,
    [
      t('statement', 'Masked statement reference'),
      n('charges', 'Statement charges'),
      n('credits', 'Statement credits'),
      n('receipts', 'Approved receipts'),
      n('fees', 'Verified fees'),
    ],
    (v) => [
      result('Statement net', no(v, 'charges') - no(v, 'credits')),
      result(
        'Unreconciled difference',
        no(v, 'charges') - no(v, 'credits') - no(v, 'receipts') - no(v, 'fees'),
      ),
    ],
    'Manual reconciliation, no card details.',
  ),
  def(
    'M14.01',
    'People',
    'Workforce capacity',
    h,
    [
      t('department', 'Department'),
      n('approved', 'Approved positions', 0, 10000),
      n('filled', 'Filled positions', 0, 10000),
      n('planned', 'Planned hires', 0, 10000),
      n('salary', 'Monthly cost per planned hire'),
    ],
    (v) => {
      guard(no(v, 'filled') + no(v, 'planned') <= no(v, 'approved'), 'Headcount exceeds approved positions.')
      return [
        result('Remaining vacancies', no(v, 'approved') - no(v, 'filled') - no(v, 'planned')),
        result('Incremental monthly cost', no(v, 'planned') * no(v, 'salary')),
      ]
    },
    'Plan only; no automatic hiring.',
  ),
  def(
    'M14.07',
    'People',
    'Probation review',
    h,
    [
      r('employee', 'Employee', 'employee'),
      d('start', 'Probation start'),
      d('end', 'Proposed review date'),
      e('decision', 'Recommendation', ['Confirm', 'Extend', 'Do not confirm']),
      t('evidence', 'Fictional review evidence'),
    ],
    (v) => [result('Probation days', days(v, 'start', 'end')), result('Recommendation', str(v, 'decision'))],
    'Review recommendation only; does not alter employment dates.',
  ),
  def(
    'M14.08',
    'People',
    'Transfer or promotion review',
    h,
    [
      r('employee', 'Employee', 'employee'),
      t('old', 'Current unit/role'),
      t('new', 'Proposed unit/role'),
      n('salary', 'Current monthly amount'),
      n('proposed', 'Proposed monthly amount'),
      d('effective', 'Effective date'),
    ],
    (v) => {
      guard(str(v, 'old') !== str(v, 'new'), 'Proposed role must differ.')
      return [
        result('Monthly change', no(v, 'proposed') - no(v, 'salary')),
        result('Annualized change', 12 * (no(v, 'proposed') - no(v, 'salary'))),
      ]
    },
    'No automatic HR, account or payroll changes.',
  ),
  def(
    'M14.09',
    'People',
    'Performance review',
    h,
    [
      r('employee', 'Employee', 'employee'),
      d('start', 'Period start'),
      d('end', 'Period end'),
      n('delivery', 'Delivery score / 100', 0, 100),
      n('quality', 'Quality score / 100', 0, 100),
      n('development', 'Development score / 100', 0, 100),
      t('evidence', 'Fictional review evidence'),
    ],
    (v) => {
      range(v, 'start', 'end')
      return [
        result(
          'Equal-weight review score',
          (no(v, 'delivery') + no(v, 'quality') + no(v, 'development')) / 3,
        ),
      ]
    },
    'Provisional equal weights, not a compensation or disciplinary decision.',
  ),
  def(
    'M14.10',
    'People',
    'Learning certification',
    h,
    [
      r('employee', 'Employee', 'employee'),
      t('course', 'Course / certification'),
      d('start', 'Completed on'),
      d('end', 'Valid until'),
      n('hours', 'Learning hours'),
      n('cost', 'Training cost'),
    ],
    (v) => [
      result('Validity days', days(v, 'start', 'end')),
      result('Cost per hour', no(v, 'hours') ? no(v, 'cost') / no(v, 'hours') : 0),
    ],
    'Fictional qualification evidence only.',
  ),
  def(
    'M15.04',
    'Time',
    'Overtime premium workpaper',
    h,
    [
      r('employee', 'Employee', 'employee'),
      d('on', 'Worked date'),
      n('regular', 'Regular hours', 0, 24),
      n('ot', 'Overtime hours', 0, 24),
      n('rate', 'Approved hourly rate'),
      n('multiplier', 'Verified multiplier', 1, 10),
    ],
    (v) => {
      guard(no(v, 'regular') + no(v, 'ot') <= 24, 'Daily hours cannot exceed 24.')
      return [result('Scenario overtime amount', no(v, 'ot') * no(v, 'rate') * no(v, 'multiplier'))]
    },
    'No statutory multiplier default. No payroll amendment.',
  ),
  def(
    'M15.05',
    'Time',
    'Leave accrual workpaper',
    h,
    [
      r('employee', 'Employee', 'employee'),
      t('leave', 'Leave type'),
      n('opening', 'Opening balance days'),
      n('earned', 'Accrued days'),
      n('taken', 'Approved taken days'),
      n('lapsed', 'Expired days'),
    ],
    (v) => {
      const balance = no(v, 'opening') + no(v, 'earned') - no(v, 'taken') - no(v, 'lapsed')
      guard(balance >= 0, 'Leave balance cannot be negative in this scenario.')
      return [result('Closing leave balance', balance)]
    },
    'No change to live leave balance.',
  ),
  def(
    'M16.03',
    'Payroll workpapers',
    'Variable pay and arrears',
    f,
    [
      r('employee', 'Employee', 'employee'),
      t('period', 'Period YYYY-MM'),
      n('bonus', 'Approved bonus'),
      n('arrears', 'Approved arrears'),
      n('recovery', 'Approved recovery'),
      n('already', 'Previously included'),
    ],
    (v) => {
      guard(/^\d{4}-(0[1-9]|1[0-2])$/.test(str(v, 'period')), 'Use YYYY-MM.')
      return [
        result(
          'Proposed payroll adjustment',
          no(v, 'bonus') + no(v, 'arrears') - no(v, 'recovery') - no(v, 'already'),
        ),
      ]
    },
    'No payroll modification.',
  ),
  def(
    'M17.04',
    'Sales',
    'Opportunity value',
    s,
    [
      r('customer', 'Customer', 'customer'),
      n('value', 'Expected sale LKR'),
      n('probability', 'Win probability %', 0, 100),
      n('cost', 'Estimated direct cost'),
      d('close', 'Expected close'),
      e('stage', 'Stage', ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']),
    ],
    (v) => {
      guard(str(v, 'stage') !== 'Won' || no(v, 'probability') === 100, 'Won probability must be 100%.')
      guard(str(v, 'stage') !== 'Lost' || no(v, 'probability') === 0, 'Lost probability must be zero.')
      return [
        result('Weighted pipeline value', pct(v, 'value', 'probability')),
        result('Expected weighted margin', ((no(v, 'value') - no(v, 'cost')) * no(v, 'probability')) / 100),
      ]
    },
    'Pipeline scenario; no sale is created.',
  ),
  def(
    'M17.05',
    'Sales',
    'Territory quota review',
    s,
    [
      t('territory', 'Territory'),
      d('start', 'From'),
      d('end', 'Until'),
      n('quota', 'Sales quota', 1),
      n('actual', 'Actual sales'),
      n('pipeline', 'Weighted pipeline'),
    ],
    (v) => {
      range(v, 'start', 'end')
      return [
        result('Quota achieved %', (100 * no(v, 'actual')) / no(v, 'quota')),
        result('Forecast gap', no(v, 'quota') - no(v, 'actual') - no(v, 'pipeline')),
      ]
    },
    'Does not change commissions or agent assignments.',
  ),
  def(
    'M18.02',
    'Sales',
    'Sales agreement utilization',
    s,
    [
      r('customer', 'Customer', 'customer'),
      r('sku', 'Tyre', 'product'),
      n('committed', 'Committed units', 1),
      n('released', 'Previously released units'),
      n('new', 'New requested units'),
      n('price', 'Agreed unit price', 1),
      d('start', 'Effective from'),
      d('end', 'Until'),
    ],
    (v) => {
      range(v, 'start', 'end')
      guard(no(v, 'released') + no(v, 'new') <= no(v, 'committed'), 'Exceeds agreement quantity.')
      return [
        result('Proposed release value', no(v, 'new') * no(v, 'price')),
        result('Remaining units', no(v, 'committed') - no(v, 'released') - no(v, 'new')),
      ]
    },
    'Agreement workpaper; baseline order pricing unchanged.',
  ),
  def(
    'M20.05',
    'Digital commerce',
    'Settlement fee reconciliation',
    f,
    [
      t('batch', 'Provider batch reference'),
      n('gross', 'Gross captured'),
      n('refund', 'Refunds'),
      n('fee', 'Provider fee'),
      n('tax', 'Tax on fee'),
      n('settled', 'Actual settled amount'),
    ],
    (v) => {
      const net = no(v, 'gross') - no(v, 'refund') - no(v, 'fee') - no(v, 'tax')
      return [result('Expected settlement', net), result('Difference', no(v, 'settled') - net)]
    },
    'Manual reconciliation, no provider interaction.',
  ),
  def(
    'M20.06',
    'Digital commerce',
    'Chargeback evidence',
    fs,
    [
      r('sale', 'Sale', 'sale'),
      t('case', 'Provider case reference'),
      n('original', 'Original amount'),
      n('dispute', 'Disputed amount'),
      d('received', 'Received'),
      d('due', 'Evidence due'),
      e('decision', 'Recommendation', ['Accept', 'Contest']),
    ],
    (v) => {
      le(v, 'dispute', 'original')
      return [
        result('Evidence window days', days(v, 'received', 'due')),
        result('Amount at risk', no(v, 'dispute')),
      ]
    },
    'No gateway dispute submission.',
  ),
  def(
    'M22.07',
    'Inventory',
    'Replenishment proposal',
    i,
    [
      r('sku', 'Tyre', 'product'),
      n('available', 'Available units'),
      n('inbound', 'Confirmed inbound units'),
      n('demand', 'Expected demand'),
      n('min', 'Minimum stock'),
      n('target', 'Target stock'),
      n('pack', 'Pack size', 1, 100000),
    ],
    (v) => {
      le(v, 'min', 'target')
      guard(Number.isInteger(no(v, 'pack')), 'Use whole pack units.')
      const projected = no(v, 'available') + no(v, 'inbound') - no(v, 'demand')
      return [
        result('Projected available', projected),
        result(
          'Order suggestion',
          projected < no(v, 'min')
            ? Math.ceil(Math.max(0, no(v, 'target') - projected) / no(v, 'pack')) * no(v, 'pack')
            : 0,
        ),
      ]
    },
    'Forecast includes confirmed inbound exactly once; no PO is created.',
  ),
  def(
    'M22.08',
    'Inventory',
    'Consignment settlement',
    fi,
    [
      r('supplier', 'Stock owner', 'supplier'),
      r('sku', 'Tyre', 'product'),
      n('received', 'Consigned units received'),
      n('sold', 'Sold units'),
      n('returned', 'Returned units'),
      n('unit', 'Consignment unit cost'),
    ],
    (v) => {
      guard(
        no(v, 'sold') + no(v, 'returned') <= no(v, 'received'),
        'Consignment quantities exceed received units.',
      )
      return [
        result('Remaining owned-by-supplier units', no(v, 'received') - no(v, 'sold') - no(v, 'returned')),
        result('Settlement proposal', no(v, 'sold') * no(v, 'unit')),
      ]
    },
    'Scenario does not change owned stock.',
  ),
  def(
    'M22.09',
    'Inventory',
    'Bundle availability',
    i,
    [
      r('first', 'Component A', 'product'),
      r('second', 'Component B', 'product'),
      n('aStock', 'Available component A'),
      n('bStock', 'Available component B'),
      n('aQty', 'A per bundle', 1),
      n('bQty', 'B per bundle', 1),
      n('order', 'Bundles requested', 1),
    ],
    (v) => {
      guard(str(v, 'first') !== str(v, 'second'), 'Use distinct components.')
      const cap = Math.min(
        Math.floor(no(v, 'aStock') / no(v, 'aQty')),
        Math.floor(no(v, 'bStock') / no(v, 'bQty')),
      )
      return [result('Possible bundles', cap), result('Short bundles', Math.max(0, no(v, 'order') - cap))]
    },
    'No virtual inventory or stock deduction.',
  ),
  def(
    'M23.02',
    'Warehouse',
    'Putaway capacity proposal',
    i,
    [
      r('sku', 'Tyre', 'product'),
      t('bin', 'Destination bin'),
      n('capacity', 'Unit capacity', 1),
      n('existing', 'Occupied units'),
      n('incoming', 'Incoming units', 1),
      n('weightCap', 'Weight capacity KG', 1),
      n('weightUsed', 'Current weight KG'),
      n('unitWeight', 'Incoming unit weight KG', 0.001),
    ],
    (v) => {
      guard(no(v, 'existing') + no(v, 'incoming') <= no(v, 'capacity'), 'Unit capacity exceeded.')
      const weight = no(v, 'weightUsed') + no(v, 'incoming') * no(v, 'unitWeight')
      guard(weight <= no(v, 'weightCap'), 'Weight capacity exceeded.')
      return [
        result('Remaining units', no(v, 'capacity') - no(v, 'existing') - no(v, 'incoming')),
        result('Remaining KG', no(v, 'weightCap') - weight),
      ]
    },
    'Planning only; actual bin movement uses existing Warehouse controls.',
  ),
  def(
    'M23.03',
    'Warehouse',
    'Bin replenishment',
    i,
    [
      r('sku', 'Tyre', 'product'),
      t('source', 'Reserve bin'),
      t('target', 'Pick bin'),
      n('reserve', 'Reserve available'),
      n('picked', 'Pick bin available'),
      n('min', 'Minimum pick level'),
      n('max', 'Target pick level'),
    ],
    (v) => {
      guard(str(v, 'source') !== str(v, 'target'), 'Bins must differ.')
      le(v, 'min', 'max')
      return [
        result(
          'Suggested transfer units',
          no(v, 'picked') < no(v, 'min')
            ? Math.min(no(v, 'reserve'), Math.max(0, no(v, 'max') - no(v, 'picked')))
            : 0,
        ),
      ]
    },
    'Planning only; use bin transfer to perform stock movement.',
  ),
  def(
    'M23.04',
    'Warehouse',
    'Picking wave capacity',
    i,
    [
      t('wave', 'Wave label'),
      n('orders', 'Orders', 1),
      n('units', 'Units to pick', 1),
      n('capacity', 'Units per picker per shift', 1),
      n('pickers', 'Available pickers', 1, 1000),
      d('due', 'Ship date'),
    ],
    (v) => [
      result('Expected shift capacity', no(v, 'capacity') * no(v, 'pickers')),
      result(
        'Additional shifts',
        Math.max(0, Math.ceil(no(v, 'units') / (no(v, 'capacity') * no(v, 'pickers'))) - 1),
      ),
    ],
    'Work allocation preview; no stock reservation.',
  ),
  def(
    'M23.06',
    'Warehouse',
    'Cycle count variance',
    i,
    [
      r('sku', 'Tyre', 'product'),
      t('bin', 'Counted bin'),
      n('expected', 'Expected quantity'),
      n('counted', 'Independent count'),
      n('unit', 'Unit cost'),
    ],
    (v) => [
      result('Quantity variance', no(v, 'counted') - no(v, 'expected')),
      result('Value variance', (no(v, 'counted') - no(v, 'expected')) * no(v, 'unit')),
    ],
    'Independent variance workpaper; correction must use Stock control.',
  ),
  def(
    'M23.07',
    'Warehouse',
    'Cross-dock allocation',
    i,
    [
      r('purchase', 'Inbound purchase', 'purchase'),
      r('sale', 'Outbound sale', 'sale'),
      r('sku', 'Tyre', 'product'),
      n('received', 'Accepted inbound units'),
      n('demand', 'Outbound units required'),
      n('staged', 'Proposed cross-dock quantity', 1),
    ],
    (v) => {
      le(v, 'staged', 'received')
      le(v, 'staged', 'demand')
      return [
        result('Remaining inbound', no(v, 'received') - no(v, 'staged')),
        result('Remaining outbound', no(v, 'demand') - no(v, 'staged')),
      ]
    },
    'Planning proposal; does not bypass receiving/picking.',
  ),
  def(
    'M24.04',
    'Fleet',
    'Trip load manifest',
    i,
    [
      t('vehicle', 'Vehicle reference'),
      d('start', 'Departure date'),
      d('end', 'Return date'),
      n('weight', 'Loaded KG'),
      n('capacity', 'Rated KG', 1),
      n('volume', 'Loaded cubic metres'),
      n('volumeCap', 'Rated cubic metres', 0.001),
      n('stops', 'Stops', 1, 1000),
    ],
    (v) => {
      range(v, 'start', 'end')
      le(v, 'weight', 'capacity')
      le(v, 'volume', 'volumeCap')
      return [
        result('Weight utilization %', (100 * no(v, 'weight')) / no(v, 'capacity')),
        result('Volume utilization %', (100 * no(v, 'volume')) / no(v, 'volumeCap')),
      ]
    },
    'Capacity workpaper; dispatch booking still handled by existing route controls.',
  ),
  def(
    'M24.06',
    'Fleet',
    'Fuel and running cost',
    i,
    [
      t('vehicle', 'Vehicle ref'),
      n('start', 'Opening odometer KM'),
      n('end', 'Closing odometer KM'),
      n('litres', 'Litres', 0.001),
      n('fuel', 'Fuel cost LKR'),
      n('other', 'Other running cost'),
    ],
    (v) => {
      guard(no(v, 'end') > no(v, 'start'), 'Closing odometer must increase.')
      const km = no(v, 'end') - no(v, 'start')
      return [
        result('KM per litre', km / no(v, 'litres')),
        result('Cost per KM', (no(v, 'fuel') + no(v, 'other')) / km),
      ]
    },
    'Manual cost analysis; no fuel or GL posting.',
  ),
  def(
    'M24.08',
    'Fleet',
    'Carrier freight comparison',
    fi,
    [
      r('supplier', 'Carrier', 'supplier'),
      n('distance', 'Distance KM', 1),
      n('rate', 'LKR per KM'),
      n('base', 'Fixed charges'),
      n('extras', 'Approved surcharge'),
      n('quoted', 'Quoted value'),
    ],
    (v) => {
      const estimate = no(v, 'distance') * no(v, 'rate') + no(v, 'base') + no(v, 'extras')
      return [result('Estimated freight', estimate), result('Quote variance', no(v, 'quoted') - estimate)]
    },
    'No carrier purchase or payable creation.',
  ),
  def(
    'M24.10',
    'Fleet',
    'Route capacity plan',
    i,
    [
      t('route', 'Route label'),
      n('stops', 'Planned stops', 1),
      n('drive', 'Drive minutes'),
      n('service', 'Service minutes per stop'),
      n('available', 'Available work minutes', 1),
      n('vehicles', 'Vehicles', 1, 1000),
    ],
    (v) => {
      const need = no(v, 'drive') + no(v, 'stops') * no(v, 'service')
      return [
        result('Planned minutes', need),
        result('Capacity shortage minutes', Math.max(0, need - no(v, 'available') * no(v, 'vehicles'))),
      ]
    },
    'Route scenario; no live map or dispatch booking.',
  ),
  def(
    'M25.03',
    'Workshop',
    'Breakdown downtime',
    i,
    [
      t('asset', 'Equipment reference'),
      d('start', 'Out of service from'),
      d('end', 'Restored on'),
      n('hours', 'Actual downtime hours', 0, 1e5),
      n('rate', 'Estimated loss per hour'),
    ],
    (v) => {
      guard(no(v, 'hours') <= days(v, 'start', 'end') * 24, 'Downtime exceeds elapsed window.')
      return [result('Estimated downtime cost', no(v, 'hours') * no(v, 'rate'))]
    },
    'Downtime workpaper; no equipment state update.',
  ),
  def(
    'M25.04',
    'Workshop',
    'Work order parts estimate',
    i,
    [
      t('job', 'Work order reference'),
      r('sku', 'Spare / tyre', 'product'),
      n('qty', 'Parts quantity', 1),
      n('cost', 'Unit part cost'),
      n('hours', 'Labour hours'),
      n('rate', 'Labour rate'),
    ],
    (v) => [
      result('Parts estimate', no(v, 'qty') * no(v, 'cost')),
      result('Total estimate', no(v, 'qty') * no(v, 'cost') + no(v, 'hours') * no(v, 'rate')),
    ],
    'No actual part issue or billing.',
  ),
  def(
    'M27.01',
    'Quality',
    'Tyre sampling inspection',
    i,
    [
      r('sku', 'Tyre', 'product'),
      t('lot', 'Lot reference'),
      n('lotSize', 'Lot size', 1),
      n('sample', 'Sample count', 1),
      n('defects', 'Defective sample units'),
      n('max', 'Allowed defective units'),
    ],
    (v) => {
      le(v, 'sample', 'lotSize')
      le(v, 'defects', 'sample')
      le(v, 'max', 'sample')
      return [
        result('Observed defect %', (100 * no(v, 'defects')) / no(v, 'sample')),
        result('Recommendation', no(v, 'defects') <= no(v, 'max') ? 'Accept sample' : 'Hold lot for review'),
      ]
    },
    'Demo sample plan, no automatic release or certified quality standard.',
  ),
  def(
    'M27.03',
    'Quality',
    'Corrective action effectiveness',
    i,
    [
      t('finding', 'Nonconformance reference'),
      t('cause', 'Root cause'),
      t('action', 'Corrective action'),
      n('before', 'Observed defects before', 0),
      n('after', 'Observed defects after', 0),
      n('target', 'Maximum acceptable defects'),
      d('due', 'Retest date'),
    ],
    (v) => [
      result('Defect reduction', no(v, 'before') - no(v, 'after')),
      result(
        'Retest recommendation',
        no(v, 'after') <= no(v, 'target') ? 'Effective' : 'Further action required',
      ),
    ],
    'Approval is not an inventory release.',
  ),
  def(
    'M27.05',
    'Quality',
    'Calibration tolerance review',
    i,
    [
      t('instrument', 'Instrument tag'),
      n('referenceValue', 'Reference measurement', -1e10),
      n('measured', 'Observed measurement', -1e10),
      n('tolerance', 'Maximum absolute error'),
      d('on', 'Calibration date'),
      d('due', 'Next due'),
    ],
    (v) => {
      range(v, 'on', 'due')
      const error = Math.abs(no(v, 'measured') - no(v, 'referenceValue'))
      return [
        result('Absolute measurement error', error),
        result(
          'Recommendation',
          error <= no(v, 'tolerance') ? 'Within tolerance' : 'Remove from use for review',
        ),
      ]
    },
    'Demo result; not a calibration certificate.',
  ),
  def(
    'M30.02',
    'Imports',
    'LC and insurance estimate',
    f,
    [
      r('supplier', 'Supplier', 'supplier'),
      n('goods', 'Goods amount in currency'),
      n('rate', 'LKR exchange rate', 0.000001),
      n('cover', 'Insurance cover %', 0, 200),
      n('premium', 'Premium %', 0, 100),
      n('fee', 'Bank charges LKR'),
    ],
    (v) => {
      const cover = (no(v, 'goods') * no(v, 'rate') * no(v, 'cover')) / 100
      return [
        result('Insured LKR', cover),
        result('Insurance premium estimate', (cover * no(v, 'premium')) / 100),
        result('Total fees estimate', (cover * no(v, 'premium')) / 100 + no(v, 'fee')),
      ]
    },
    'No actual letter of credit or insurance binding.',
  ),
  def(
    'M30.03',
    'Imports',
    'Customs cost workpaper',
    f,
    [
      r('purchase', 'Purchase', 'purchase'),
      n('goods', 'Goods value LKR'),
      n('freight', 'Freight LKR'),
      n('insurance', 'Insurance LKR'),
      n('duty', 'Reviewed duty amount'),
      n('tax', 'Reviewed nonrecoverable taxes'),
      n('units', 'Accepted units', 1),
    ],
    (v) => {
      const total = no(v, 'goods') + no(v, 'freight') + no(v, 'insurance') + no(v, 'duty') + no(v, 'tax')
      return [result('Scenario landed cost', total), result('Landed cost per unit', total / no(v, 'units'))]
    },
    'No official customs assessment; existing landed cost unchanged.',
  ),
  def(
    'M35.02',
    'Supply planning',
    'Sales and operations balance',
    fi,
    [
      r('sku', 'Tyre', 'product'),
      n('opening', 'Opening units'),
      n('demand', 'Consensus demand'),
      n('supply', 'Confirmed supply'),
      n('capacity', 'Additional feasible supply'),
    ],
    (v) => [
      result('Projected ending inventory', no(v, 'opening') + no(v, 'supply') - no(v, 'demand')),
      result(
        'Uncovered demand',
        Math.max(0, no(v, 'demand') - no(v, 'opening') - no(v, 'supply') - no(v, 'capacity')),
      ),
    ],
    'Scenario, not supply reservation.',
  ),
  def(
    'M35.03',
    'Supply planning',
    'Safety stock policy',
    i,
    [
      r('sku', 'Tyre', 'product'),
      n('daily', 'Daily demand'),
      n('lead', 'Lead days'),
      n('buffer', 'Safety stock units'),
      n('target', 'Target stock'),
      e('source', 'Source type', ['Supplier', 'Internal transfer']),
    ],
    (v) => {
      const reorder = no(v, 'daily') * no(v, 'lead') + no(v, 'buffer')
      guard(no(v, 'target') >= reorder, 'Target must cover lead demand and safety stock.')
      return [result('Reorder point', reorder), result('Target excess units', no(v, 'target') - reorder)]
    },
    'Single safety buffer in this calculation. No MRP posting.',
  ),
  def(
    'M35.04',
    'Supply planning',
    'Available-to-promise preview',
    i,
    [
      r('sku', 'Tyre', 'product'),
      n('stock', 'Physical usable stock'),
      n('reserved', 'Reserved stock'),
      n('inbound', 'Confirmed inbound before promise'),
      n('demand', 'Other committed demand'),
      n('request', 'New request', 1),
      d('date', 'Promise date'),
    ],
    (v) => {
      le(v, 'reserved', 'stock')
      const atp = Math.max(0, no(v, 'stock') - no(v, 'reserved') + no(v, 'inbound') - no(v, 'demand'))
      return [
        result('Available to promise', atp),
        result('Request shortfall', Math.max(0, no(v, 'request') - atp)),
      ]
    },
    'Scenario inputs, not a binding customer promise.',
  ),
  def(
    'M39.01',
    'Strategy',
    'Objective target review',
    m,
    [
      t('objective', 'Objective'),
      n('baseline', 'Baseline', -1e10),
      n('target', 'Target', -1e10),
      n('current', 'Current measurement', -1e10),
      d('due', 'Due date'),
    ],
    (v) => {
      guard(no(v, 'target') !== no(v, 'baseline'), 'Target must differ from baseline.')
      return [
        result(
          'Progress %',
          (100 * (no(v, 'current') - no(v, 'baseline'))) / (no(v, 'target') - no(v, 'baseline')),
        ),
      ]
    },
    'Tracking scenario, not a policy approval.',
  ),
  def(
    'M39.02',
    'Strategy',
    'Investment proposal',
    f,
    [
      t('objective', 'Objective reference'),
      n('initial', 'Initial cost', 1),
      n('annual', 'Annual recurring cost'),
      n('benefit', 'Annual benefit'),
      n('years', 'Evaluation years', 1, 30),
      t('risk', 'Risk assumptions'),
    ],
    (v) => {
      const annual = no(v, 'benefit') - no(v, 'annual')
      return [
        result('Undiscounted net benefit', annual * no(v, 'years') - no(v, 'initial')),
        result('Simple payback years', annual > 0 ? round(no(v, 'initial') / annual) : 'No positive payback'),
      ]
    },
    'Approval does not authorize spending.',
  ),
  def(
    'M39.03',
    'Strategy',
    'Portfolio selection',
    f,
    [
      n('budget', 'Available portfolio ceiling'),
      n('selected', 'Already selected proposals'),
      n('candidate', 'Candidate cost'),
      n('benefit', 'Candidate estimated benefit'),
    ],
    (v) => {
      guard(no(v, 'selected') + no(v, 'candidate') <= no(v, 'budget'), 'Portfolio ceiling exceeded.')
      return [
        result('Remaining ceiling', no(v, 'budget') - no(v, 'selected') - no(v, 'candidate')),
        result('Candidate net benefit', no(v, 'benefit') - no(v, 'candidate')),
      ]
    },
    'Selection scenario only; does not increase spending authority.',
  ),
  def(
    'M39.04',
    'Strategy',
    'Investment benefits review',
    f,
    [
      t('investment', 'Investment reference'),
      n('planned', 'Planned benefit'),
      n('realized', 'Measured benefit'),
      n('cost', 'Actual cost'),
      d('review', 'Review date'),
    ],
    (v) => [
      result('Benefit variance', no(v, 'realized') - no(v, 'planned')),
      result('Net realized benefit', no(v, 'realized') - no(v, 'cost')),
    ],
    'Manual benefits review.',
  ),
]
export function canScenario(role: string, definition: Definition): boolean {
  return role === 'Manager' || definition.roles.includes(role as Role)
}
export function definitionFor(id: unknown): Definition {
  const found = definitions.find((d) => d.id === id)
  if (!found) throw Error('Unknown workpaper.')
  return found
}
export type SourceRecord = {
  id: string
  name?: string
  brand?: string
  model?: string
  code?: string
  type?: string
  kind?: string
  status?: string
  active?: boolean
  exit?: string
}
export type Workspace = {
  products?: SourceRecord[]
  suppliers?: SourceRecord[]
  customers?: SourceRecord[]
  docs?: SourceRecord[]
  ops?: SourceRecord[]
}
export function sourceRows(db: Workspace, source: Source): SourceRecord[] {
  switch (source) {
    case 'product':
      return (db.products || []).filter((x) => x.active !== false)
    case 'supplier':
      return db.suppliers || []
    case 'customer':
      return db.customers || []
    case 'employee':
      return (db.ops || []).filter((x) => x.kind === 'employee' && !x.exit)
    case 'sale':
      return (db.docs || []).filter((x) => x.type === 'Sale' && x.status !== 'Cancelled')
    case 'purchase':
      return (db.docs || []).filter((x) => x.type === 'Purchase' && x.status !== 'Cancelled')
    case 'vehicle':
      return (db.ops || []).filter((x) => x.kind === 'vehicle' && x.active !== false)
  }
}
export function normalize(definition: Definition, raw: Record<string, unknown>, db: Workspace): Values {
  const values: Values = {}
  for (const field of definition.fields) {
    const value = raw[field.key]
    guard(typeof value === 'string' || typeof value === 'number', field.label + ' is required.')
    const text = String(value).trim()
    guard(text.length > 0 && text.length <= 150, field.label + ' is required (max 150 chars).')
    if (field.kind === 'number') {
      const value = Number(text)
      guard(
        Number.isFinite(value) && value >= (field.min ?? 0) && value <= (field.max ?? 1e10),
        field.label + ' is outside the valid range.',
      )
      values[field.key] = value
    } else {
      if (field.kind === 'date')
        guard(
          /^\d{4}-\d{2}-\d{2}$/.test(text) &&
            Number.isFinite(Date.parse(text)) &&
            new Date(text).toISOString().slice(0, 10) === text,
          'Invalid date: ' + field.label,
        )
      if (field.kind === 'choice') guard(field.options?.includes(text), 'Invalid choice: ' + field.label)
      if (field.kind === 'source' && field.source)
        guard(
          sourceRows(db, field.source).some((x) => x.id === text),
          'Source no longer available: ' + field.label,
        )
      values[field.key] = field.key === 'reference' ? text.toUpperCase() : text
    }
  }
  return values
}
