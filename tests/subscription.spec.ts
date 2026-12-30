import { describe, it, expect, afterEach } from 'vitest'
import {
  begin,
  change,
  status,
  projection,
  subscription,
  member,
  parseAmount,
  history,
  estimate,
  invoiceView,
} from '../src/domain/rules/subscription'
import { storeChange, readBook, storageKey } from '../src/services/storage/subscription'

const now = '2026-12-12'
const owner = { id: 'admin', role: 'Manager' },
  payer = { id: 'accounts', role: 'Accounts' }
const initial = begin(now)
const appointed = change(
  initial,
  owner,
  'HQ',
  { type: 'payer', enabled: true, expires: '2027-12-31', limit: 5000000 },
  now,
)
const bill = appointed.bills[0] as (typeof appointed.bills)[number]
const debit = { type: 'pay' as const, id: bill.id, amount: 300000, timeout: true, ref: 'T-123' }
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
describe('Tread subscriber, Revision 9', () => {
  it('restricts payer appointment, reads and electronic payment to separate principals', () => {
    expect(member(payer, 'HQ', initial, now)).toBeNull()
    expect(member(payer, 'HQ', appointed, now)).toBe('payer')
    for (const user of [
      { id: 'staff-a', role: 'Accounts' },
      { id: 'sales', role: 'Sales' },
      { ...payer, readOnly: true },
      { id: 'customer', role: 'Customer' },
    ]) {
      expect(member(user, 'HQ', appointed, now)).toBeNull()
    }
    expect(member(owner, 'depot', appointed, now)).toBeNull()
    expect(() => change(appointed, owner, 'HQ', debit, now)).toThrow()
    expect(() => change(appointed, payer, 'HQ', { type: 'payer', enabled: false }, now)).toThrow()
    expect(() => change(appointed, payer, 'HQ', { ...debit, id: 'other' }, now)).toThrow()
  })
  it('R903 and FX19/20 freeze only the uncertain invoice until evidence is resolved once', () => {
    const pending = change(appointed, payer, 'HQ', debit, now)
    const doc = pending.bills[0] as typeof bill
    expect(projection(doc, now)).toMatchObject({
      availableMinor: 0,
      exposureMinor: 300000,
      appliedMinor: 0,
      collectionBlock: 'UNKNOWN_ATTEMPT',
    })
    expect(() => change(pending, payer, 'HQ', { ...debit, ref: 'new' }, now)).toThrow()
    for (const success of [false, true]) {
      const resolve = { type: 'resolve' as const, id: doc.id, ref: debit.ref, success }
      const next = change(pending, payer, 'HQ', resolve, now)
      expect(projection(next.bills[0] as typeof bill, now).availableMinor).toBe(
        bill.totalMinor - (success ? 300000 : 0),
      )
      expect(() => change(next, payer, 'HQ', resolve, now)).toThrow()
      expect(() => change(next, payer, 'HQ', debit, now)).toThrow()
    }
  })
  it('keeps historical lines stable, sums only paid days, and closes each period once', () => {
    expect(initial.bills[1]?.totalMinor).toBe(1000000)
    expect(initial.bills[0]?.totalMinor).toBe(500000)
    expect(status(bill, now)).toBe('Overdue')
    const next = change(appointed, payer, 'HQ', { type: 'addon', enabled: true }, '2026-12-17')
    expect(estimate(next, now.slice(0, 7)).totalMinor).toBe(500000 + 72581)
    const closed = history(next, '2027-01-01')
    expect(closed.bills).toHaveLength(3)
    expect(history(closed, '2027-01-25')).toEqual(closed)
    expect(closed.bills.slice(1)).toEqual(initial.bills)
    expect(estimate(closed, '2027-01').totalMinor).toBe(650000)
  })
  it('rejects wrong tenant, duplicate period, overpayment, altered lines and invalid minor units', () => {
    for (const bad of ['-1', '1e2', '1.009', '0', 'Infinity', '']) expect(() => parseAmount(bad)).toThrow()
    expect(parseAmount('10.05')).toBe(1005)
    expect(() => change(appointed, payer, 'HQ', { ...debit, amount: bill.totalMinor + 1 }, now)).toThrow()
    expect(subscription.safeParse({ ...appointed, tenant: 'XYZ' }).success).toBe(false)
    expect(subscription.safeParse({ ...appointed, bills: [bill, bill] }).success).toBe(false)
    expect(subscription.safeParse({ ...appointed, bills: [{ ...bill, totalMinor: 25 }] }).success).toBe(false)
  })
  it('protects saved records and rechecks grant and revision at commit', async () => {
    sessionStorage.setItem('hmtp:session', 'admin')
    const book = readBook()
    await storeChange(book, { type: 'payer', enabled: true, expires: '2099-12-31', limit: 5000000 })
    await expect(
      storeChange(book, { type: 'payer', enabled: true, expires: '2099-12-31', limit: 5000000 }),
    ).rejects.toThrow()
    sessionStorage.setItem('hmtp:session', 'sales')
    await expect(storeChange(readBook(), debit)).rejects.toThrow()
    localStorage.setItem(storageKey, 'corrupt')
    expect(() => readBook()).toThrow()
    expect(localStorage.getItem(storageKey)).toBe('corrupt')
  })
})

it('R902 enforces expiry and both payment and recurring price ceilings', () => {
  const limited = change(
    initial,
    owner,
    'HQ',
    { type: 'payer', enabled: true, limit: 10000, expires: '2026-12-13' },
    now,
  )
  expect(member(payer, 'HQ', limited, '2026-12-13')).toBeNull()
  expect(() => change(limited, payer, 'HQ', debit, now)).toThrow(/limit/)
  expect(() => change(limited, payer, 'HQ', { type: 'addon', enabled: true }, now)).toThrow(/limit/)
  expect(() =>
    change(initial, owner, 'HQ', { type: 'payer', enabled: true, expires: now, limit: 100 }, now),
  ).toThrow()
})
it('R905 exports only the posted invoice with a balance revision, excluding staff and payment evidence', () => {
  const next = change(appointed, payer, 'HQ', debit, now)
  const view = invoiceView(next, bill.id, new Date('2026-12-12T09:00:00Z'))
  expect(view).toMatchObject({
    groupId: 'HMTP-G1',
    currency: 'LKR',
    availableMinor: 0,
    exposureMinor: 300000,
  })
  expect(view.lines[0]?.balanceRevision).toBe(1)
  expect(JSON.stringify(view)).not.toMatch(/T-123|accounts|payments|assignments/)
})
