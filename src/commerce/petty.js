export const pettyDefaults = () => ({
  name: 'Showroom float',
  custodian: 'Accounts desk',
  limit: 50000,
  low: 5000,
  expenseLimit: 10000,
  approval: 5000,
  categories: ['Local travel', 'Stationery', 'Refreshments', 'Courier', 'Repairs', 'Other'],
  active: true,
  accounts: true,
  transfers: false,
  requireReceipt: true,
})
function text(value, label, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw Error('Check ' + label + '.')
  return value.trim()
}
function amount(value, min = 1, max = 1e9) {
  if (
    (typeof value !== 'number' && typeof value !== 'string') ||
    String(value).trim() === '' ||
    !Number.isSafeInteger(+value) ||
    +value < min ||
    +value > max
  )
    throw Error('Enter a whole LKR amount from ' + min + ' to ' + max + '.')
  return +value
}
export function pettyBalance(db) {
  return db.vouchers.reduce((s, v) => s + (v.status === 'Posted' ? v.change : 0), 0)
}
function settings(db, a) {
  const limit = amount(a.limit)
  if (limit < pettyBalance(db)) throw Error('Return excess cash before lowering the float limit.')
  const expenseLimit = amount(a.expenseLimit, 1, limit)
  const categories = text(a.categories, 'categories', 600)
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean)
  if (
    !categories.length ||
    categories.some((v) => v.length > 48) ||
    new Set(categories.map((v) => v.toLowerCase())).size !== categories.length
  )
    throw Error('Use distinct categories up to 48 characters each.')
  return {
    name: text(a.name, 'fund name', 60),
    custodian: text(a.custodian, 'custodian', 60),
    limit,
    low: amount(a.low, 0, limit - 1),
    expenseLimit,
    approval: amount(a.approval, 0, expenseLimit),
    categories,
    active: a.active === true,
    accounts: a.accounts === true,
    transfers: a.transfers === true,
    requireReceipt: a.requireReceipt === true,
  }
}
export function mayPostPetty(user, cfg, kind) {
  return (
    !!user?.id &&
    cfg.active &&
    (user.role === 'Manager' ||
      (user.role === 'Accounts' && cfg.accounts && (['Expense', 'Count'].includes(kind) || cfg.transfers)))
  )
}
export function pettyAction(db, a, user, day, next, cash) {
  const cfg = db.pettyPolicy
  const balance = pettyBalance(db)
  if (a.type === 'pettySettings') {
    db.pettyPolicy = settings(db, a)
    return { event: 'Petty cash settings updated', ref: db.pettyPolicy.name }
  }
  const old = db.vouchers.find((v) => v.id === a.id)
  const result = (v, label) => ({ event: 'Petty cash · ' + label, ref: v.id })
  function checkExpense(v) {
    if (v.amount > cfg.expenseLimit) throw Error('Expense exceeds the voucher limit.')
    if (!cfg.categories.includes(v.category)) throw Error('Choose a current expense category.')
    if (cfg.requireReceipt && !v.receipt) throw Error('Enter the receipt reference.')
    if (
      v.receipt &&
      db.vouchers.some(
        (x) =>
          x !== v &&
          x.kind === 'Expense' &&
          x.status !== 'Rejected' &&
          !x.reversedBy &&
          x.receipt.toLowerCase() === v.receipt.toLowerCase() &&
          x.payee.toLowerCase() === v.payee.toLowerCase(),
      )
    )
      throw Error('This payee and receipt are already recorded.')
  }
  function post(v) {
    const final = balance + v.change
    if (final < 0) throw Error('Insufficient petty cash. Replenish the fund first.')
    if (final > cfg.limit) throw Error('This exceeds the float limit.')
    v.status = 'Posted'
    v.posted = day
    v.postedBy = user.id
    v.balance = final
    v.order = db.sequence + 1
    if (v.source === 'Expense') cash(v.change, 'Expense', v.id, 'Petty cash', v.category + ' · ' + v.note)
    return result(v, v.kind + ' posted')
  }
  if (a.type === 'pettyReview') {
    if (!old || old.status !== 'Pending' || old.user === user.id)
      throw Error('Select a pending expense from a different operator.')
    old.reviewed = day
    old.reviewer = user.id
    if (a.approve !== true) {
      old.reason = text(a.reason, 'rejection reason')
      old.status = 'Rejected'
      return result(old, 'Rejected')
    }
    if (!cfg.active) throw Error('The fund is paused.')
    checkExpense(old)
    return post(old)
  }
  if (!cfg.active) throw Error('The fund is paused.')
  if (a.type === 'pettyReverse') {
    if (!old || old.status !== 'Posted' || old.reversedBy || old.reverses || old.kind === 'Count')
      throw Error('This voucher cannot be reversed.')
    const reverse = {
      id: next('PC'),
      date: day,
      user: user.id,
      source: old.source,
      kind: 'Reversal',
      amount: old.amount,
      change: -old.change,
      reverses: old.id,
      category: old.category,
      payee: old.payee,
      note: text(a.reason, 'reversal reason'),
      fund: cfg.name,
      custodian: cfg.custodian,
    }
    old.reversedBy = reverse.id
    db.vouchers.unshift(reverse)
    return post(reverse)
  }
  const kind = a.kind
  if (!['Expense', 'Top-up', 'Return', 'Count'].includes(kind) || !mayPostPetty(user, cfg, kind))
    throw Error('Action unavailable for this operator.')
  const n = amount(a.amount, kind === 'Count' ? 0 : 1)
  const v = {
    id: next('PC'),
    date: day,
    user: user.id,
    kind,
    source: kind,
    note: text(a.note, 'description', 140),
    fund: cfg.name,
    custodian: cfg.custodian,
    amount: n,
    change: kind === 'Count' ? 0 : kind === 'Top-up' ? n : -n,
  }
  db.vouchers.unshift(v)
  if (kind === 'Count') {
    if (Number(a.expected) !== balance) throw Error('Book balance changed. Count again.')
    v.variance = n - balance
  }
  if (kind === 'Expense') {
    v.category = text(a.category, 'category', 48)
    v.payee = text(a.payee, 'payee', 80)
    v.receipt = a.receipt?.trim() ? text(a.receipt, 'receipt reference', 60) : ''
    checkExpense(v)
    if (n > balance) throw Error('Insufficient petty cash. Replenish the fund first.')
    if (user.role !== 'Manager' && n > cfg.approval) {
      v.status = 'Pending'
      return result(v, 'Submitted for approval')
    }
  }
  return post(v)
}
