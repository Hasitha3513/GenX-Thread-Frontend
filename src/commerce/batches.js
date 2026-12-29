// Opening balances also migrate old browser databases without inventing receipt dates.
export function upgrade(db) {
  db.cheques ??= []
  db.batches ??= db.products.map((p) => ({
    id: 'OPEN-' + p.id,
    sku: p.id,
    code: 'Opening',
    date: '',
    shop: p.shop,
    depot: p.depot,
    cost: p.cost,
    ref: 'Opening balance',
  }))
  return db
}
export const batchValue = (db, sku) =>
  db.batches.reduce((v, b) => v + (!sku || b.sku === sku ? (b.shop + b.depot) * b.cost : 0), 0)
export const costOf = (parts) => parts.reduce((s, t) => s + t.qty * t.cost, 0)
export function sliceParts(parts, skip, count) {
  const out = []
  for (const t of parts) {
    const offset = Math.min(skip, t.qty)
    skip -= offset
    const qty = Math.min(t.qty - offset, count)
    if (qty) out.push({ ...t, qty })
    count -= qty
  }
  if (count) throw Error('Original allocation missing.')
  return out
}
// Receipts append in posting order. Each location consumes its oldest available batch.
export function allocate(db, p, qty, place, ref, day, next, options) {
  const rows = db.batches.filter((b) => b.sku === p.id)
  if (qty < 0) {
    let need = -qty
    const result = []
    for (const b of rows) {
      if (options.batchId && options.batchId !== b.id) continue
      const n = Math.min(b[place], need)
      if (n) {
        b[place] -= n
        need -= n
        result.push({ batch: b.id, qty: n, cost: b.cost, place })
      }
      if (!need) break
    }
    if (need) throw Error('Insufficient stock in the selected batch at this location.')
    return result
  }
  if (options.restore?.length) {
    if (options.restore.reduce((s, x) => s + x.qty, 0) !== qty) throw Error('Batch allocation mismatch.')
    for (const part of options.restore) {
      const b = rows.find((x) => x.id === part.batch)
      if (!b) throw Error('Batch missing.')
      b[place] += part.qty
    }
    return options.restore.map((t) => ({ ...t, place }))
  }
  const id = next('LOT'),
    code = options.code?.trim() || id
  if (rows.some((x) => x.code.toLowerCase() === code.toLowerCase()))
    throw Error('Use a unique batch code for this tyre.')
  const cost = options.cost ?? p.cost
  db.batches.push({ id, code, sku: p.id, shop: 0, depot: 0, [place]: qty, date: day, cost, ref })
  return [{ batch: id, qty, cost, place }]
}
