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
export const collectAtDoor = (d) => (d.dueDate ? 0 : Math.max(0, d.total - d.paid))
export const paymentChoices = (delivery) => [
  delivery === 'Delivery' ? ['Pay on delivery', 'Cash on delivery'] : ['Pay on pickup', 'Cash at pickup'],
  ['Credit', 'Customer credit'],
  ['Transfer pending', 'Bank transfer · verify with shop'],
  ['Card demo', 'Card simulator'],
]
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
