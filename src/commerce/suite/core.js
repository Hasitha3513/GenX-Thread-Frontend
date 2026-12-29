// Shared helpers for the transaction-local copy owned by domain.post.
export const records = (db, kind) => (db.ops || []).filter((r) => r.kind === kind)
export const total = (rows, key) =>
  rows.reduce((n, x) => n + (typeof key === 'function' ? key(x) : x[key] || 0), 0)
export function ensure(ok, msg = 'Check the selected values.') {
  if (!ok) throw Error(msg)
}
export function get(rows, id) {
  const found = rows.find((r) => r.id === id)
  ensure(found, 'Record unavailable. Refresh and try again.')
  return found
}
export function amount(v, min = 1, max = 1e10) {
  const n = Number(v)
  ensure(
    v !== '' && v != null && Number.isSafeInteger(n) && n >= min && n <= max,
    'Enter a whole amount from ' + min + ' to ' + max + '.',
  )
  return n
}
export function required(v) {
  ensure(typeof v === 'string' && v.trim().length > 0, 'Complete the required fields.')
  return v.trim()
}
export function choice(v, values) {
  ensure(values.includes(v), 'Choose an available option.')
  return v
}
export function date(v, min = '1900-01-01', max = '9999-12-31') {
  ensure(
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      isFinite(Date.parse(v)) &&
      new Date(v).toISOString().startsWith(v) &&
      v >= min &&
      v <= max,
    'Check the date.',
  )
  return v
}
export const days = (start, end) => Math.floor((Date.parse(end) - Date.parse(start)) / 86400000)
export const team = ['Sales', 'Accounts', 'Inventory']
export const finance = ['Accounts'],
  selling = ['Sales'],
  supply = ['Inventory']
export function review(row, user, day, status) {
  ensure(row.status === 'Pending', 'This decision has already been made.')
  Object.assign(row, { status, reviewedBy: user.id, reviewed: day })
  return row
}
