const add = (list, fn) => list.reduce((n, x) => n + fn(x), 0)
// Demo plan. An explicit monthly plan replaces these values for that agent and period.
export function earnings(db, id, month) {
  const plan = db.plans.find((p) => p.agent === id && p.month === month) ?? {
    target: 1000000,
    rate: 2,
    bonus: 10000,
    benefit: 'Fuel allowance',
  }
  const docs = db.docs.filter(
    (d) =>
      d.type === 'Sale' &&
      d.status === 'Completed' &&
      d.agent === id &&
      d.paid === d.total &&
      [d.completed || d.date, d.settled || d.date].sort()[1].startsWith(month),
  )
  const lines = docs.map((d) => ({
    id: d.id,
    name: d.name,
    net:
      d.total -
      (d.bill?.tax || 0) -
      d.fee +
      add(
        db.returns.filter((r) => r.doc === d.id && r.status === 'Approved'),
        (r) => r.net ?? r.delta,
      ),
  }))
  const sales = add(lines, (t) => t.net)
  const commission = Math.round((sales * plan.rate) / 100)
  const benefit = sales >= plan.target ? plan.bonus : 0
  const paid = add(
    db.payouts.filter((x) => x.agent === id && x.month === month),
    (x) => x.amount,
  )
  return {
    plan,
    lines,
    sales,
    commission,
    benefit,
    paid,
    balance: commission + benefit - paid,
    progress: (sales * 100) / plan.target,
  }
}
