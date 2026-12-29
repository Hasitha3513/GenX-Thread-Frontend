export const defaultPlan = () => ({
  active: true,
  unit: 100,
  minimum: 100,
  cap: 20,
  silver: 5000,
  gold: 15000,
  silverBonus: 25,
  goldBonus: 50,
  freeDelivery: true,
})
export function configurePlan(a) {
  const plan = defaultPlan()
  for (const key of Object.keys(plan)) {
    if (typeof plan[key] === 'boolean') {
      plan[key] = a[key] === true
      continue
    }
    const value = Number(a[key]),
      max = key === 'cap' ? 100 : key.endsWith('Bonus') ? 500 : 1e9
    if (
      a[key] === '' ||
      !Number.isSafeInteger(value) ||
      value < (key.endsWith('Bonus') ? 0 : 1) ||
      value > max
    )
      throw Error('Check the reward thresholds and rates.')
    plan[key] = value
  }
  if (plan.silver >= plan.gold) throw Error('Gold threshold must exceed Silver.')
  return plan
}
export function wallet(db, id) {
  const plan = db.rewardPlan
  const entries = db.points.filter((x) => x.party === id)
  const balance = entries.reduce((s, x) => s + x.points, 0)
  const lifetime = entries.reduce((s, x) => s + (x.earned ? x.points : 0), 0)
  const tier = lifetime >= plan.gold ? 'Gold' : lifetime >= plan.silver ? 'Silver' : 'Member'
  const bonus = tier === 'Gold' ? plan.goldBonus : tier === 'Silver' ? plan.silverBonus : 0
  return {
    entries,
    balance,
    lifetime,
    tier,
    bonus,
    unit: plan.unit,
    free: plan.active && plan.freeDelivery && tier === 'Gold',
    next: tier === 'Gold' ? null : tier === 'Silver' ? plan.gold : plan.silver,
  }
}
export function redeemLimit(db, member, subtotal) {
  const plan = db.rewardPlan
  const max = Math.min(member.balance, Math.floor((subtotal * plan.cap) / 100), subtotal - 1)
  return plan.active && max >= plan.minimum ? max : 0
}
export const projected = (net, rule) =>
  rule ? Math.floor((Math.max(0, net) * (100 + rule.bonus)) / (100 * rule.unit)) : 0
// Each sale owns its posting state. Repeated unrelated actions do not duplicate points.
export function syncRewards(db, day) {
  for (const d of db.docs) {
    if (!d.rewardRule) continue
    const post = (points, label, earned = false) => {
      if (points) db.points.unshift({ party: d.party, ref: d.id, points, label, earned, date: day })
    }
    if (d.redeemed && !d.debited) {
      post(-d.redeemed, 'Redeemed')
      d.debited = true
    }
    const adjustments = db.returns.filter((r) => r.doc === d.id && r.status === 'Approved')
    const restore =
      d.status === 'Cancelled' ? d.redeemed : adjustments.reduce((s, r) => s + (r.restoredPoints || 0), 0)
    post(restore - (d.restored || 0), 'Points returned')
    d.restored = restore
    if (d.status !== 'Completed' || d.paid !== d.total) continue
    const net = adjustments.reduce((s, r) => s + (r.net ?? r.delta), d.bill.merchandise)
    const earned = projected(net, d.rewardRule)
    post(earned - (d.earned || 0), d.earned == null ? 'Purchase earned' : 'Return adjustment', true)
    d.earned = earned
  }
}
