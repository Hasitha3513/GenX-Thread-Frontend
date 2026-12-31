// @ts-check
/** @typedef {{type?: string, matching?: string, matchedTotal?: number, total: number, paid: number, status?: string}} PurchaseAmount */
/** @param {PurchaseAmount} doc */
export const strictPurchase = (doc) => doc.type === 'Purchase' && doc.matching === 'Strict'
/** Recognized liability, not the outstanding order commitment. @param {PurchaseAmount} doc */
export function purchaseLiability(doc) {
  return strictPurchase(doc) ? doc.matchedTotal ?? 0 : doc.total
}
/** @param {PurchaseAmount} doc */
export function purchasePayable(doc) {
  return doc.type === 'Purchase' && (strictPurchase(doc) ? doc.matchedTotal && doc.matchedTotal > 0 : doc.status === 'Received')
}
