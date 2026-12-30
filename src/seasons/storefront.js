import { eventsOn, watchCalendarDate, localDate } from './calendar.js'

// Public pages read only the calendar. They must not seed or modify the demo ERP.
import { workspaceKey } from '../services/storage/browser.js'
export { workspaceKey }
export function readCalendar(browser = window) {
  try {
    const root = JSON.parse(browser.localStorage.getItem(workspaceKey))
    const branch = browser.sessionStorage?.getItem('hmtp:branch')
    return root?.branches?.find((b) => b.branchId === branch)?.seasonCalendar ?? root?.seasonCalendar
  } catch {
    return undefined
  }
}
export function watchStorefront(show, page = document, browser = window, now = Date.now) {
  const refresh = (date) => show(eventsOn(date, readCalendar(browser))[0] || null)
  function sync(e) {
    if (e.key === workspaceKey || e.key === null) refresh(localDate(now()))
  }
  const stop = watchCalendarDate(refresh, page, browser, now)
  browser.addEventListener('storage', sync)
  return () => {
    stop()
    browser.removeEventListener('storage', sync)
  }
}
