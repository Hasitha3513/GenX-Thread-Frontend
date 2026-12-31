export type Fields = Record<string, string>
export type Evidence = Record<string, string | number>
export type User = { id: string; role: string; subscriber?: string }
export type Ticket = {
  kind: 'control'
  id: string
  flow: string
  user: string
  date: string
  reference: string
  values: Fields
  status: 'Pending' | 'Approved' | 'Declined' | 'Withdrawn' | 'Closed'
  result: Evidence
  reviewer?: string
  reviewed?: string
  reason?: string
  closed?: string
  closingNote?: string
  closedBy?: string
}
export type Source = {
  id: string
  days?: number
  leaveType?: string
  start?: string
  requirement?: string
  values?: Record<string, string | number>
  reviewer?: string
  version?: number
  results?: { label: string; value: string | number }[]
  lines?: { id: string; qty: number; received?: number }[]
  component?: string
  cancelled?: string
  from?: string
  verify?: boolean
  name?: string
  status?: string
  active?: boolean
  kind?: string
  party?: string
  type?: string
  delivery?: string
  exit?: string
  role?: string
  login?: string
  branch?: string
  accessVersion?: number
  employee?: string
  code?: string
  date?: string
  amount?: number
  paid?: number
  total?: number
  depot?: number
  shop?: number
  period?: string
  staffEPF?: number
  employerEPF?: number
  employerETF?: number
  apit?: number
  net?: number
  gross?: number
  price?: number
  qty?: number
  cost?: number
  ref?: string
  bin?: string
  sku?: string
  user?: string
  route?: string
  method?: string
  received?: number
  meter?: number
  category?: string
  centre?: string
  ceiling?: number
  costCentre?: string
  orderedOn?: string
  binPurpose?: string
  capacity?: number
  purpose?: string
  qualityHold?: unknown
  recall?: unknown
  gift?: { card: string; amount: number }
  giftRefund?: number
  doc?: string
  agent?: string
  costing?: { qty: number; parts: number; part?: string; labour: number; travel: number; total: number }
  due?: string
}
export type DB = {
  audit?: { date: string; event: string; ref: string }[]
  snapshots?: { day: string; tested?: string }[]
  journals: {
    id: string
    amount: number
    credit: string
    debit: string
    note: string
    status: string
    date: string
    user: string
    reviewer: string
    reviewed: string
  }[]
  ops: Source[]
  returns: Source[]
  docs: Source[]
  products: Source[]
  customers: Source[]
  suppliers: Source[]
  batches: Source[]
  agents: Source[]
  cash: Source[]
  settings: { name: string; address: string; phone: string }
  branchId?: string
  revision?: number
  closedThrough?: string
}
export const tickets = (db: DB, flow?: string) =>
  db.ops.filter((x) => x.kind === 'control' && (!flow || (x as Ticket).flow === flow)) as Ticket[]
export const active = (db: DB, flow: string) => tickets(db, flow).filter((x) => x.status === 'Approved')
export function check(value: unknown, message: string): asserts value {
  if (!value) throw Error(message)
}
export function get<T extends { id: string }>(rows: T[], id: string | undefined): T {
  const row = rows.find((x) => x.id === id)
  check(row, 'Source record is no longer available. Refresh the form.')
  return row
}
export type Field = {
  key: string
  label: string
  kind: 'text' | 'date' | 'number' | 'month' | 'textarea' | 'choice' | 'source'
  options?: string[]
  source?: string
  min?: number
  max?: number
}
export const text = (key: string, label: string): Field => ({ key, label, kind: 'text' })
export const date = (key: string, label: string): Field => ({ key, label, kind: 'date' })
export const month = (key: string, label: string): Field => ({ key, label, kind: 'month' })
export const memo = (key: string, label: string): Field => ({ key, label, kind: 'textarea' })
export const number = (key: string, label: string, min = 0, max = 1e10): Field => ({
  key,
  label,
  kind: 'number',
  min,
  max,
})
export const choice = (key: string, label: string, ...options: string[]): Field => ({
  key,
  label,
  kind: 'choice',
  options,
})
export const link = (key: string, label: string, source = key): Field => ({
  key,
  label,
  kind: 'source',
  source,
})
export const dated = [date('start', 'Effective from'), date('end', 'Valid through')]
export const F = ['Accounts'],
  H = ['HR'],
  I = ['Inventory'],
  S = ['Sales'],
  A = ['Accounts', 'Inventory', 'Sales', 'HR']
export type Context = {
  available: (sku: string) => number
  addPayItem: (input: Record<string, unknown>) => Source
  reorder: (input: Record<string, unknown>) => Source
  cash: (amount: number, category: string, ref: string, method: string, note: string) => void
  db: DB
  day: string
  u: User
  v: Fields
  reference: string
  active: (flow: string) => Ticket[]
  unique: (key: string) => void
  tax: (start: string, end: string) => { amount: number; kind: string; code: string; ref: string }[]
  ledger: (start: string, end: string) => { debit: string; credit: string; amount: number; ref: string }[]
}
export type Flow = {
  id: string
  name: string
  area: string
  roles: string[]
  fields: Field[]
  explain: string
  calculate: (c: Context) => Evidence
  apply?: (c: Context, t: Ticket) => void
  finish?: (c: Context, t: Ticket) => void
  permanent?: boolean
}
export function group(area: string, roles: string[]) {
  return (
    id: string,
    name: string,
    explain: string,
    fields: Field[],
    calculate: Flow['calculate'],
    extra: Partial<Flow> = {},
  ): Flow => ({ id, name, area, roles, fields, explain, calculate, ...extra })
}
export function sources(db: DB, source: string): Source[] {
  if (source.startsWith('paper/'))
    return db.ops
      .filter(
        (x) =>
          x.kind === 'standardScenario' &&
          x.requirement === source.slice(6) &&
          ['Approved', 'Archived'].includes(x.status || ''),
      )
      .map((x) => ({ id: x.id, name: String(x.values?.reference) }))
  if (source.startsWith('M')) return active(db, source).map((x) => ({ id: x.id, name: x.reference }))
  switch (source) {
    case 'outbound':
      return db.ops.filter((x) => x.kind === 'outbound' && 'state' in x && x.state !== 'Acknowledged')
    case 'customer':
      return db.customers
    case 'supplier':
      return db.suppliers
    case 'product':
      return db.products.filter((x) => x.active !== false)
    case 'batch':
      return db.batches.filter((x) => Number(x.depot) + Number(x.shop) > 0)
    case 'agent':
      return db.agents.filter((x) => x.active)
    case 'document':
      return db.docs.filter((x) => x.status !== 'Cancelled')
    case 'sale':
      return db.docs.filter((x) => x.type === 'Sale' && x.status === 'Completed')
    case 'delivery':
      return db.docs.filter(
        (x) => x.delivery === 'Delivery' && ['Ready', 'Confirmed', 'Placed'].includes(x.status || ''),
      )
    case 'purchase':
      return db.docs.filter((x) => x.type === 'Purchase' && x.status !== 'Cancelled')
    case 'employee':
      return db.ops.filter((x) => x.kind === 'employee' && !x.exit)
    case 'leaver':
      return db.ops.filter((x) => x.kind === 'employee' && x.exit)
    case 'staff':
      return db.ops.filter((x) => x.kind === 'staff' && x.active)
    case 'expense':
      return db.cash.filter((x) => x.category === 'Expense' && Number(x.amount) < 0)
    case 'vendorPayment':
      return db.cash.filter((x) => x.category === 'Procurement' && Number(x.amount) < 0)
    case 'receipt':
      return db.cash.filter((x) => x.method === 'Card demo' && Number(x.amount) > 0)
    case 'till':
      return db.ops.filter((x) => x.kind === 'shift' && x.status === 'Open')
    default:
      return db.ops.filter((x) => x.kind === source && x.active !== false)
  }
}
export function clean(raw: unknown, max = 140): string {
  check(typeof raw === 'string' || typeof raw === 'number', 'Complete all required fields.')
  const v = String(raw).trim()
  check(
    v.length > 0 && v.length <= max && !/[\u0000-\u0008]/.test(v),
    'Use 1–' + max + ' characters per field.',
  )
  return v
}
export function normalize(db: DB, flow: Flow, input: Record<string, unknown>) {
  const values: Fields = {}
  for (const f of flow.fields) {
    const val = clean(input[f.key], f.kind === 'textarea' ? 4000 : 140)
    if (f.kind === 'number')
      check(
        /^\d+$/.test(val) && Number.isSafeInteger(+val) && +val >= (f.min ?? 0) && +val <= (f.max ?? 1e10),
        'Check ' + f.label + '. Enter a whole value in range.',
      )
    if (f.kind === 'date')
      check(
        /^\d{4}-\d\d-\d\d$/.test(val) &&
          Number.isFinite(Date.parse(val)) &&
          new Date(val).toISOString().startsWith(val),
        'Invalid date for ' + f.label,
      )
    if (f.kind === 'month') check(/^\d{4}-(0[1-9]|1[012])$/.test(val), 'Choose a valid month.')
    if (f.kind === 'choice') check(f.options?.includes(val), 'Invalid option for ' + f.label)
    if (f.source) get(sources(db, f.source), val)
    values[f.key] = val
  }
  if (values.start && values.end) check(values.start <= values.end, 'End date must follow the start.')
  return values
}
export const vnum = (v: Fields, k: string) => Number(v[k])
export const key = (s: string | undefined) => s?.trim().toUpperCase()
export const overlap = (x: Fields, v: Fields) =>
  String(x.start) <= String(v.end) && String(v.start) <= String(x.end)
export const sum = <T>(rows: T[], fn: (x: T) => number) => rows.reduce((a, x) => a + fn(x), 0)
export function distinct(rows: Ticket[], v: Fields, field: string, dated = false) {
  check(
    !rows.some((x) => key(x.values[field]) === key(v[field]) && (!dated || overlap(x.values, v))),
    'A conflicting active record already exists for ' + field + '.',
  )
}
export const authorized = (f: Flow, u: User) =>
  f.area === 'Subscriber records'
    ? (u.id === 'admin' && u.role === 'Manager' && u.subscriber === 'owner') ||
      (u.id === 'accounts' && u.role === 'Accounts' && u.subscriber === 'payer')
    : u.role === 'Manager' || f.roles.includes(u.role)
export function reader(t: Ticket, u: User) {
  return !(
    t.flow === 'M14.11' &&
    (t.values.respondent?.toLowerCase() === u.id.toLowerCase() ||
      t.values.respondent?.toLowerCase() === u.id.replace(/^staff-/, '').toLowerCase())
  )
}
