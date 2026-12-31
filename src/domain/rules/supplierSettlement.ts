type SettlementRecord = {
  kind: string
  id: string
  party?: string
  status?: string
  document?: string
  amount?: number
  advance?: string
  reviewed?: string
  date?: string
  order?: string
}
type SettlementDb = { ops: SettlementRecord[] }
export function reservedPayments(db: SettlementDb, document: string, except = '') {
  return db.ops
    .filter(
      (r) =>
        ['supplierPayment', 'supplierAdvanceAllocation'].includes(r.kind) &&
        r.document === document &&
        r.id !== except &&
        ['Pending', 'Approved'].includes(r.status || ''),
    )
    .reduce((n, r) => n + (r.amount || 0), 0)
}
export function latestBeneficiary(db: SettlementDb, party: string) {
  // Newest submitted change suspends release until independently verified or rejected.
  return db.ops.find((r) => r.kind === 'supplierBeneficiary' && r.party === party && r.status !== 'Rejected')
}
export function approvedBeneficiary(db: SettlementDb, party: string, expected?: string) {
  const current = latestBeneficiary(db, party)
  if (!current || current.status !== 'Approved' || (expected && current.id !== expected)) {
    throw Error('Verify the current supplier beneficiary before releasing a bank payment.')
  }
  return current.id
}
export function advanceRemaining(db: SettlementDb, id: string, reserved = true) {
  const original = db.ops.find((r) => r.kind === 'supplierAdvance' && r.id === id && r.status === 'Posted')
  if (!original) return 0
  return (
    (original.amount || 0) -
    db.ops
      .filter(
        (r) =>
          r.advance === id &&
          ['supplierAdvanceAllocation', 'supplierAdvanceRefund'].includes(r.kind) &&
          (r.status === 'Posted' || (reserved && ['Pending', 'Approved'].includes(r.status || ''))),
      )
      .reduce((n, r) => n + (r.amount || 0), 0)
  )
}
