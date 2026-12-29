import { ensure, get, records, total } from './core.js'

// Invoices may contain a mix of tagged and untagged tyres. An untagged
// return must never take the slot (or cost) of an issued serial.
function consume(parts, qty, batch) {
  const out = []
  for (const p of parts) {
    if (batch && p.batch !== batch) continue
    const take = Math.min(p.qty, qty)
    if (take) out.push({ ...p, qty: take })
    p.qty -= take
    qty -= take
    if (!qty) break
  }
  ensure(!qty, 'Original batch allocation is unavailable. Review the invoice and prior returns.')
  return out
}
export function returnOptions(db, invoice, sku) {
  const line = get(get(db.docs, invoice).lines, sku)
  const approved = db.returns.filter((r) => r.doc === invoice && r.sku === sku && r.status === 'Approved')
  const parts = line.parts?.map((p) => ({ ...p })) || []
  for (const r of approved.slice().reverse()) {
    if (r.returnParts?.length) {
      for (const p of r.returnParts) consume(parts, p.qty, p.batch)
    } else if (parts.length) consume(parts, r.qty) // returns recorded before serial selection
  }
  const tags = records(db, 'unit').filter(
    (x) =>
      x.invoice === invoice &&
      x.sku === sku &&
      ['Issued', 'Replaced'].includes(x.status) &&
      line.serials?.includes(x.serial),
  )
  const issued = tags.filter((x) => x.status === 'Issued')
  const loose = line.qty - total(approved, 'qty') - tags.length
  return { parts, tags, issued, loose }
}

export function putBack(unit) {
  Object.assign(unit, { status: 'In stock', invoice: '', party: '', until: '', sold: '' })
}

export function cancelUnits(db, invoice, sku) {
  for (const x of records(db, 'unit')) {
    if (x.invoice === invoice && x.sku === sku && x.status === 'Issued') putBack(x)
  }
}

export function receiveUnits(db, r, a) {
  const { parts, tags, issued, loose } = returnOptions(db, r.doc, r.sku)
  const selected = a.serials ?? []
  ensure(Array.isArray(selected), 'Select the returned serials.')
  const serials = selected.map((s) => String(s).trim().toUpperCase())
  ensure(
    new Set(serials).size === serials.length && serials.length <= r.qty,
    'Choose each serial once, up to the return quantity.',
  )
  const untagged = r.qty - serials.length
  ensure(
    untagged <= loose && (!tags.length || !untagged || a.untagged === untagged),
    'Scan the exact serials and confirm any untagged quantity.',
  )
  const units = serials.map((code) => {
    const unit = issued.find((x) => x.serial === code)
    ensure(unit, 'Serial does not belong to an eligible tyre on this invoice.')
    ensure(
      !records(db, 'fit').some((f) => f.unit === unit.id && !f.removed),
      'Remove the fitted tyre before returning it.',
    )
    ensure(
      !records(db, 'claim').some((c) => c.unit === unit.id && ['Submitted', 'Inspected'].includes(c.status)),
      'Resolve the open warranty claim first.',
    )
    return unit
  })
  const restore = []
  // Reserve every tagged position first, including warranty replacements.
  for (const tag of tags) {
    const allocation = consume(parts, 1, tag.batch)
    if (units.includes(tag)) restore.push(...allocation)
  }
  if (untagged && parts.length) restore.push(...consume(parts, untagged))
  r.serials = serials
  r.returnParts = restore
  for (const unit of units) {
    if (a.restock) putBack(unit)
    else unit.status = 'Quarantined'
  }
  return restore.length ? restore : null
}
