export function terms(db, party, day) {
  const policy = db.credit.find((c) => c.id === party) || { limit: 0, days: 30, enabled: false }
  const unpaid = db.docs.filter(
    (d) =>
      d.type === 'Sale' &&
      d.party === party &&
      d.status !== 'Cancelled' &&
      d.total > d.paid &&
      (d.dueDate || d.originalMethod === 'On account' || d.method === 'On account'),
  )
  const used = unpaid.reduce((s, d) => s + d.total - d.paid, 0)
  const overdue = unpaid.some((d) => d.dueDate && d.dueDate < day)
  return {
    ...policy,
    used,
    overdue,
    available: policy.enabled && !overdue ? Math.max(0, policy.limit - used) : 0,
  }
}
export const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const isTransferOrder = (d) =>
  d.type === 'Sale' && (d.originalMethod === 'Transfer pending' || !!d.bankReference)
export const awaitingTransfer = (d) => isTransferOrder(d) && d.status !== 'Cancelled' && d.total > d.paid
export const collectAtDoor = (d) =>
  d.dueDate || isTransferOrder(d) || d.status === 'Cancelled' ? 0 : Math.max(0, d.total - d.paid)
// A pending cheque reserves capacity for receipts but is not a cleared payment.
export function pickupBlock(db, d, day) {
  if (d.delivery !== 'Pickup' || d.status !== 'Ready' || d.total <= d.paid) return ''
  if (awaitingTransfer(d)) return 'Verify the transfer before pickup.'
  if (!d.dueDate) return 'Collect the outstanding balance or approve credit before pickup.'
  const policy = terms(db, d.party, day)
  if (!policy.enabled || policy.overdue || policy.used > policy.limit)
    return 'Credit is disabled, overdue or over limit. Collect payment or review credit terms.'
  return ''
}
export const canConvertPickup = (db, d) =>
  d.type === 'Sale' &&
  d.delivery === 'Pickup' &&
  d.status === 'Ready' &&
  (d.originalMethod || d.method) === 'Pay on pickup' &&
  !d.dueDate &&
  d.total > d.paid &&
  !isTransferOrder(d) &&
  db.tenders.counter.includes('On account')
export function creditDue(db, party, amount, day) {
  const policy = terms(db, party, day)
  if (amount > policy.available)
    throw Error('Credit unavailable or limit exceeded. Select another payment method.')
  return addDays(day, policy.days)
}
export const tenderLabels = {
  online: [
    ['Pay on pickup', 'Cash at pickup'],
    ['Pay on delivery', 'Cash on delivery'],
    ['Credit', 'Customer credit'],
    ['Transfer pending', 'Bank transfer'],
    ['Card demo', 'Card simulator'],
  ],
  counter: [
    ['Cash', 'Cash'],
    ['Bank transfer', 'Bank transfer'],
    ['Card demo', 'Card simulator'],
    ['Cheque', 'Cheque'],
    ['On account', 'Credit · on account'],
  ],
  receipts: [
    ['Cash', 'Cash'],
    ['Bank transfer', 'Bank transfer'],
    ['Card demo', 'Card simulator'],
    ['Cheque', 'Cheque'],
  ],
}
export function configureTenders(a) {
  const policy = {}
  for (const [kind, list] of Object.entries(tenderLabels)) {
    policy[kind] = list.map(([key]) => key).filter((key) => a[kind]?.includes(key))
  }
  for (const mode of ['Delivery', 'Pickup'])
    if (!paymentChoices(mode, policy).some(([k]) => k !== 'Credit'))
      throw Error('Keep a non-credit payment method for both pickup and delivery.')
  if (!policy.counter.some((k) => k !== 'On account') || !policy.receipts.some((k) => k !== 'Cheque'))
    throw Error('Keep a non-credit counter method and a direct receipt method.')
  if (policy.online.includes('Transfer pending') && !policy.receipts.includes('Bank transfer'))
    throw Error('Enable bank transfer receipts to offer bank transfers at checkout.')
  return policy
}
export const tenderDefaults = () =>
  Object.fromEntries(Object.entries(tenderLabels).map(([k, list]) => [k, list.map(([key]) => key)]))
export const paymentChoices = (delivery, policy) =>
  [
    delivery === 'Delivery' ? ['Pay on delivery', 'Cash on delivery'] : ['Pay on pickup', 'Cash at pickup'],
    ['Credit', 'Customer credit'],
    ['Transfer pending', 'Bank transfer · verify with shop'],
    ['Card demo', 'Card simulator'],
  ].filter(([key]) => !policy || policy.online.includes(key))
export function tracking(d) {
  if (d.status === 'Cancelled') return 'Cancelled'
  if (d.status === 'Completed') return d.delivery === 'Delivery' ? 'Delivered' : 'Collected'
  if (d.route === 'Failed') return 'Delivery attempted'
  if (d.route === 'On road') return 'Out for delivery'
  if (d.status === 'Ready') return d.delivery === 'Delivery' ? 'Ready for dispatch' : 'Ready to collect'
  return d.status
}
export function track(d, day) {
  if (!d.online) return
  const label = tracking(d)
  d.timeline ??= [{ label: 'Placed', date: d.date }]
  if (d.timeline.at(-1).label !== label) d.timeline.push({ date: day, label })
}
export function passport(db, line) {
  return (line.parts || []).map((part) => {
    const lot = db.batches.find((b) => b.id === part.batch)
    return {
      batch: lot?.code === 'Opening' ? 'Opening · ' + line.id : lot?.code || part.batch,
      qty: part.qty,
    }
  })
}
