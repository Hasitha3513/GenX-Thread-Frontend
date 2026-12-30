// @ts-check
/** @param {Pick<import('../models/staffAccess').AccessPolicy,'from'|'until'|'start'|'end'|'days'>} policy */
export function accessWindowIssue({ start, end, from, until, days }) {
  if (!Array.isArray(days) || !days.length) return 'Select at least one workday.'
  if (from && until && until < from) return 'Check the end date.'
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/
  if ((start || end) && (!clock.test(start) || !clock.test(end) || start === end))
    return 'Set both shift times, or clear both for all hours.'
  return ''
}
