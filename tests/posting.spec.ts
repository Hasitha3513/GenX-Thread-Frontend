import { expect, it } from 'vitest'
import { postingChanged } from '../src/domain/rules/posting'

it('detects another goods receipt even when the order is still partial', () => {
  const order = { status: 'Partial', paid: 0, receipts: [{ id: 'A' }] }
  const updated = { ...order, receipts: [...order.receipts, { id: 'B' }] }
  expect(postingChanged('receive', order, updated, 100, 100)).toBe(true)
  expect(postingChanged('receive', updated, structuredClone(updated), 100, 100)).toBe(false)
})

it.each(['paySale', 'payPO'])('checks the actual payment and available balance for %s', (action) => {
  const invoice = { status: 'Completed', paid: 10 }
  expect(postingChanged(action, invoice, undefined, 90, 0)).toBe(true)
  expect(postingChanged(action, invoice, { ...invoice, paid: 20 }, 90, 90)).toBe(true)
  expect(postingChanged(action, invoice, invoice, 90, 80)).toBe(true)
  expect(postingChanged(action, invoice, { ...invoice }, 90, 90)).toBe(false)
})
