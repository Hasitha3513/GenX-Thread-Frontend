import { pageEntitled } from '../domain/rules/entitlements.js'
// Presentation and local transaction policies. A server must independently authorize each real request.
const sales = [
  'chat',
  'offer',
  'decline',
  'route',
  'assign',
  'Sale',
  'Quote',
  'fulfil',
  'convert',
  'void',
  'paySale',
  'cheque',
  'return',
  'resolve',
  'customer',
]
const stock = ['Purchase', 'receive', 'order', 'stock', 'move', 'supplier', 'product', 'cancelPO']
const finance = [
  'petty',
  'entry',
  'paySale',
  'payPO',
  'pickupCredit',
  'cheque',
  'journal',
  'reviewJournal',
  'credit',
]
export const grants = {
  Manager: [
    ...new Set([
      ...sales,
      ...stock,
      ...finance,
      'agent',
      'plan',
      'payout',
      'settings',
      'seasonSettings',
      'taxRule',
      'rewardPlan',
      'period',
      'statementSettings',
      'tenderSettings',
      'pettySettings',
      'pettyReview',
      'pettyReverse',
    ]),
  ],
  Employee: ['operation'],
  HR: ['operation'],
  Accounts: finance,
  Sales: sales,
  Inventory: stock,
  Agent: ['route'],
  Customer: ['ask', 'chat', 'accept', 'withdraw', 'checkout', 'cancelOrder', 'request', 'customer'],
}
for (const role of ['Manager', 'Sales', 'Accounts', 'Inventory', 'Customer']) grants[role].push('operation')
const pages = {
  HR: ['payroll','operations','standards'],
  Accounts: [
    'operations','standards',
    'approvals',
    'planning',
    'treasury',
    'sourcing',
    'shared',
    'builder',
    'payroll',
    'insights',
    'authorise',
    'financials',
    'tills',
    'banking',
    'supLedger',
    'petty',
    'ledgers',
    'dashboard',
    'notifications',
    'sales',
    'purchases',
    'cheques',
    'profit',
    'finance',
    'reports',
    'books',
    'taxes',
    'credit',
  ],
  Sales: [
    'operations','standards',
    'tyre-care',
    'engagement',
    'trade',
    'service',
    'routes',
    'insights',
    'crm',
    'garage',
    'authorise',
    'claims',
    'serials',
    'pos',
    'tills',
    'ledgers',
    'dashboard',
    'notifications',
    'orders',
    'offers',
    'dispatch',
    'sales',
    'cheques',
    'quotes',
    'returns',
    'customers',
    'inventory',
    'alerts',
  ],
  Inventory: [
    'shared',
    'operations','standards',
    'tyre-care',
    'tyre-categories',
    'planning',
    'treasury',
    'trade',
    'service',
    'sourcing',
    'insights',
    'authorise',
    'claims',
    'warehouse',
    'serials',
    'dashboard',
    'notifications',
    'inventory',
    'alerts',
    'batches',
    'movements',
    'purchases',
    'suppliers',
  ],
}
export function canOpen(role, page, db) {
  if (!pageEntitled(db, page)) return false
  if (role === 'Manager') return true
  if (!Object.hasOwn(pages, role) || !pages[role].includes(page)) return false
  if (page === 'ledgers') return db?.statements?.[role.toLowerCase()] === true
  return true
}
export function canReadDoc(user, d) {
  if (!user || !d) return false
  if (user.role === 'Customer') return d.type !== 'Purchase' && user.id === d.party
  if (user.role === 'Agent') return false // agent stops show only delivery details
  return canOpen(user.role, { Purchase: 'purchases', Sale: 'sales', Quote: 'quotes' }[d.type])
}
export function permit(user, action) {
  return (
    !!user?.id &&
    !user.readOnly &&
    !user.denied?.includes(action) &&
    Object.hasOwn(grants, user.role) &&
    grants[user.role].includes(action)
  )
}
export const canVerifyTransfer = (user) => !!user?.id && ['Manager', 'Accounts'].includes(user.role)
export function authorize(db, user, a) {
  if (!permit(user, a.type)) throw Error('Sign in with a permitted demo account.')
  const d = db.docs.find((x) => x.id === a.id)
  if (
    user.role === 'Agent' &&
    (!db.agents.some((x) => x.active && x.id === user.id) ||
      d?.agent !== user.id ||
      d.delivery !== 'Delivery')
  )
    throw Error('Not your delivery.')
  if (user.role === 'Customer' && ['request', 'cancelOrder'].includes(a.type) && !canReadDoc(user, d))
    throw Error('This order belongs to another customer.')
  if (a.type === 'reviewJournal' && db.journals?.find((j) => j.id === a.id)?.user === user.id)
    throw Error('A different operator must review this journal.')
}
