// @ts-check
export const defaultProration = 'Manual'
/** @param {string} d */
export const periodOf = (d) => d.slice(0, 7)
/** @param {string} m */
export const endOf = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10)

/**
 * @param {{joined?: string, exit?: string}} p
 * @param {import('../models/payroll').PayTerms} t
 * @param {string} period
 * @param {import('../models/payroll').AttendanceTotals} attendance
 * @param {{divisor: number, proration?: string}} rates
 */
export function basicEarnings(p, t, period, attendance, rates) {
  const { days, leave, regular, unpaid } = attendance
  const calendarDays = Number(endOf(period).slice(-2))
  const firstDay = p.joined && periodOf(p.joined) === period ? Number(p.joined.slice(-2)) : 1
  const lastDay = p.exit && periodOf(p.exit) === period ? Number(p.exit.slice(-2)) : calendarDays
  const coveredDays = Math.max(0, lastDay - firstDay + 1)
  const proration = rates.proration || defaultProration
  const factor = proration === 'Calendar days' ? coveredDays / calendarDays : 1
  const fixed = Math.round(factor * t.allowance)
  const base =
    t.basis === 'Monthly'
      ? Math.max(0, Math.round(factor * t.salary) - Math.round((t.salary * unpaid) / rates.divisor))
      : t.basis === 'Daily'
        ? Math.round((days + leave) * t.salary)
        : Math.round((regular + leave * t.standard) * t.salary)
  return { calendarDays, coveredDays, proration, fixed, base }
}
