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
      (d.trips?.length ? d.trips.some((x) => x.agent === id) : d.agent === id) &&
      d.paid === d.total &&
      [d.completed || d.date, d.settled || d.date].sort()[1].startsWith(month),
  )
  const lines = docs.map((d) => {
    const gross = d.total - (d.bill?.tax || 0) - d.fee
    const value =
      gross +
      add(
        db.returns.filter((r) => r.doc === d.id && r.status === 'Approved'),
        (r) => r.net ?? r.delta,
      )
    if (!d.trips?.length || !gross) return { id: d.id, name: d.name, net: value }
    const weights = d.trips.map((t) => d.lines.find((l) => l.id === t.sku).price * t.qty),
      scale = add(weights, (n) => n)
    let cursor = 0,
      net = 0
    d.trips.forEach((t, i) => {
      const before = Math.round((value * cursor) / scale)
      cursor += weights[i]
      if (t.agent === id) net += Math.round((value * cursor) / scale) - before
    })
    return { id: d.id, name: d.name, net }
  })
  const sales = add(lines, (t) => t.net)
  const commission = Math.round((sales * plan.rate) / 100)
  const benefit = sales >= plan.target ? plan.bonus : 0
  const paid = add(
    db.payouts.filter((x) => x.agent === id && x.month === month),
    (x) => x.amount,
  )
  const recovery = add(
    (db.ops || []).filter((r) => r.kind === 'clawback' && r.agent === id && r.status === 'Approved'),
    (r) => (r.month === month ? r.amount : r.period === month ? -r.amount : 0),
  )
  return {
    plan,
    lines,
    sales,
    commission,
    benefit,
    paid,
    recovery,
    balance: commission + benefit - paid + recovery,
    progress: (sales * 100) / plan.target,
  }
}
