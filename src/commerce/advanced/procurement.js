import { approvedBeneficiary, reservedPayments } from '../../domain/rules/supplierSettlement.ts'
import { ensure, required, choice, amount, date, get, records, total, supply, finance } from '../suite/core.js'
import { purchaseLiability, strictPurchase } from '../../domain/rules/purchaseMatching.js'
import { addDays } from '../orders.js'
import { costCentres } from '../suite/finance.js'

export function supplierEligible(db, party, day) {
  const policy = records(db, 'supplierQualification').filter(r => r.party === party && r.status === 'Approved' && r.from <= day).sort((a,b) => b.from.localeCompare(a.from))[0]
  return !policy || (policy.decision === 'Qualified' && day <= policy.until)
}
export function checkPurchaseTerms(db, doc, day, ordering) {
  ensure(supplierEligible(db, doc.party, day), 'Supplier approval is suspended or expired. Existing liabilities can still be settled.')
  if (doc.agreement) {
    const a = get(records(db, 'purchaseAgreement'), doc.agreement)
    ensure(a.status === 'Approved' && a.party === doc.party && a.from <= day && a.until >= day && doc.lines.length === 1 && doc.lines[0].id === a.sku && doc.lines[0].price === a.price, 'Purchase agreement is not applicable to the current supplier, date, SKU or price.')
    const used = total(db.docs.filter(d => d.type === 'Purchase' && d.id !== doc.id && d.agreement === a.id && !['Draft','Cancelled'].includes(d.status)), d => total(d.lines, 'qty'))
    ensure(!ordering || used + doc.lines[0].qty <= a.qty, 'Agreement quantity ceiling exceeded.')
  }
  if (ordering) {
    const period = day.slice(0,7), centre = doc.costCentre || 'Operations'
    const policy = records(db, 'purchaseBudget').find(r => r.period === period && r.centre === centre && r.status === 'Approved')
    if (policy) {
      const committed = total(db.docs.filter(d => d.type === 'Purchase' && d.id !== doc.id && !['Draft','Cancelled'].includes(d.status) && (d.orderedOn || d.date).startsWith(period) && (d.costCentre || 'Operations') === centre), 'total')
      ensure(committed + doc.total <= policy.ceiling, 'Approved purchase budget commitment would be exceeded.')
    }
  }
}
const independent = (row, user) => ensure(row.status === 'Pending' && row.user !== user.id, 'Pending record requires independent review.')
export const procurementActions = {
  'Submit purchase requisition': [
    supply,
    ({ db, a, add, day }) => {
      const sku = get(db.products, a.sku).id
      return add('requisition', { sku, qty: amount(a.qty,1,999), converted: 0,
        estimate: amount(a.estimate), centre: choice(a.centre, costCentres), due: date(a.due, day),
        purpose: required(a.note), status: 'Pending' }, 'REQ')
    },
  ],
  'Review purchase requisition': [
    finance,
    ({ find, a, u, day }) => {
      const r = find('requisition')
      independent(r, u)
      return Object.assign(r, { status: choice(a.decision, ['Approved','Rejected']), reviewer: u.id, reviewed: day, reason: required(a.note) })
    },
  ],
  'Convert purchase requisition': [
    supply,
    ({ a, find, execute, day }) => {
      const r = find('requisition')
      ensure(r.status === 'Approved', 'Only approved requisition balance can convert.')
      const qty = amount(a.qty, 1, r.qty - r.converted)
      const po = execute({ type: 'Purchase', matching: 'Strict', party: a.party,
        lines: [{ id: r.sku, qty, price: amount(a.price, 1, r.estimate) }], expiry: date(a.expiry || addDays(day, 7), day),
        costCentre: r.centre, agreement: a.agreement || '', source: r.id, note: r.purpose })
      r.converted += qty
      ;(r.orders ??= []).push(po)
      if (r.converted === r.qty) r.status = 'Converted'
      return r
    },
  ],
  'Propose supplier qualification': [
    supply,
    ({ db, a, add, day, rows }) => {
      const party = get(db.suppliers, a.party).id, from = date(a.from,day)
      ensure(!rows('supplierQualification').some(r => r.party === party && r.status === 'Pending'), 'Supplier already has a pending qualification.')
      return add('supplierQualification', { party, from, until: date(a.until,from), decision: choice(a.decision,['Qualified','Suspended']), evidence: required(a.note), status: 'Pending' }, 'QUAL')
    },
  ],
  'Review supplier qualification': [
    finance,
    ({ find, a, u, day }) => {
      const r = find('supplierQualification')
      independent(r,u)
      if (a.decision === 'Approved') ensure(r.from >= day, 'Effective date has passed. Submit a new proposal.')
      return Object.assign(r, { status: choice(a.decision,['Approved','Rejected']), reviewer: u.id, reviewed: day, note: required(a.note) })
    },
  ],
  'Propose purchase agreement': [
    supply,
    ({ db, a, add, day }) => {
      const party = get(db.suppliers,a.party).id, sku = get(db.products,a.sku).id, from = date(a.from,day)
      return add('purchaseAgreement', { party, sku, from, until: date(a.until,from), qty: amount(a.qty,1,999999), price: amount(a.price), evidence: required(a.note), status: 'Pending' }, 'AGR')
    },
  ],
  'Review purchase agreement': [
    finance,
    ({ find, a, u, day }) => {
      const r = find('purchaseAgreement')
      independent(r,u)
      if (a.decision === 'Approved') ensure(r.from >= day, 'Effective date has passed. Submit a new proposal.')
      return Object.assign(r, { status: choice(a.decision,['Approved','Rejected']), reviewer: u.id, reviewed: day, note: required(a.note) })
    },
  ],
  'Propose purchase budget': [
    finance,
    ({ a, add, day, rows }) => {
      const period = required(a.period), centre = choice(a.centre, costCentres)
      ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period >= day.slice(0,7), 'Choose a current or future budget month.')
      ensure(!rows('purchaseBudget').some(r => r.period === period && r.centre === centre && ['Pending','Approved'].includes(r.status)), 'A pending or approved baseline already exists for this centre/month.')
      return add('purchaseBudget', { period, centre, ceiling: amount(a.ceiling,0), evidence: required(a.note), status: 'Pending' }, 'BUD')
    },
  ],
  'Review purchase budget': [
    finance,
    ({ a, find, day, u }) => {
      const r = find('purchaseBudget')
      independent(r,u)
      return Object.assign(r, { status: choice(a.decision,['Approved','Rejected']), reviewer: u.id, reviewed: day, note: required(a.note) })
    },
  ],
  'Request supplier payment': [
    finance,
    ({ db, a, add, rows }) => {
      const doc = get(db.docs, a.document)
      ensure(strictPurchase(doc), 'This is only for strict invoice matching purchases.')
      ensure(!rows('supplierBill').some(r => r.po === doc.id && r.variance), 'Resolve disputed invoices first.')
      const reserved = reservedPayments(db,doc.id)
      const reference = required(a.reference).toUpperCase()
      ensure(!rows('supplierPayment').some(r => r.reference === reference), 'Payment reference already used.')
      return add('supplierPayment', { document: doc.id, party: doc.party, reference, amount: amount(a.amount,1,purchaseLiability(doc)-doc.paid-reserved),
        method: choice(a.method,['Cash','Bank transfer','Card demo']), beneficiary: a.method === 'Bank transfer' ? approvedBeneficiary(db,doc.party) : '', note: required(a.note), status: 'Pending' }, 'PAYREQ')
    },
  ],
  'Review supplier payment': [
    finance,
    ({ a, find, rows, db, day, u }) => {
      const r = find('supplierPayment'), doc = get(db.docs,r.document)
      independent(r,u)
      const decision = choice(a.decision,['Approved','Rejected'])
      if (decision === 'Approved') {
        ensure(!rows('supplierBill').some(x => x.po === doc.id && x.variance) && r.amount <= purchaseLiability(doc)-doc.paid, 'Supplier liability changed or disputed.')
      }
      return Object.assign(r,{ status: decision, reviewer: u.id, reviewed: day, reason: required(a.note) })
    },
  ],
  'Record approved supplier payment': [
    finance,
    ({ find, execute, u, a }) => {
      const r = find('supplierPayment')
      ensure(!r.batch && r.status === 'Approved' && r.user === u.id && r.reviewer !== u.id, 'Only the requesting operator can record this independently approved payment.')
      const evidence = required(a.note)
      execute({ type: 'payPO', id: r.document, amount: r.amount, method: r.method, paymentRequest: r.id, evidence })
      return r
    },
  ],
  'Cancel supplier payment request': [
    [],
    ({ find, a, day, u }) => {
      const r = find('supplierPayment')
      ensure(!r.batch && ['Pending','Approved'].includes(r.status), 'Only unposted, unbatched requests can be cancelled.')
      return Object.assign(r,{ status: 'Cancelled', cancelled: day, cancelledBy: u.id, cancellation: required(a.note) })
    },
  ],
}
