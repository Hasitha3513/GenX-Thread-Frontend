import { designFor } from './designs.js'
// The site celebrates on Colombo time (UTC +05:30), independent of the visitor's timezone.
const day = 86400000
const colombo = 330 * 60000
export const localDate = (now) => new Date(now + colombo).toISOString().slice(0, 10)
export const untilMidnight = (now) => day - ((now + colombo) % day)

// A row is the Vesak and Deepavali design anchor for that year, not a trading-hours calendar.
// 2026 national Vesak week (Gazette 2485/14) and Sri Lanka public holidays through 2027.
// Later anchors are planning dates from the Colombo Panchang and Vesak calendars in README.
const festivals = {
  2026: ['05-30', '11-08'],
  2027: ['05-19', '10-28'],
  2028: ['05-08', '10-17'],
  2029: ['05-27', '11-05'],
  2030: ['05-17', '10-26'],
  2031: ['05-07', '11-14'],
  2032: ['05-25', '11-02'],
  2033: ['05-14', '10-22'],
  2034: ['05-03', '11-10'],
  2035: ['05-22', '10-30'],
}

// First fast and Eid. Keep each start/end pair together, even across 31 December.
// Sri Lankan observations or published dates take priority over projected lunar dates.
const ramadan = [
  ['2026-02-19', '2026-03-21'],
  ['2027-02-08', '2027-03-10'],
  ['2028-01-28', '2028-02-26'],
  ['2029-01-16', '2029-02-14'],
  ['2030-01-05', '2030-02-04'],
  ['2030-12-26', '2031-01-24'],
  ['2031-12-16', '2032-01-14'],
  ['2032-12-04', '2033-01-03'],
  ['2033-11-23', '2033-12-23'],
  ['2034-11-12', '2034-12-12'],
  ['2035-11-01', '2035-12-01'],
]

export const themeNames = {
  christmas: 'Christmas',
  newyear: 'New Year',
  ramadan: 'Ramadan',
  eid: 'Eid al-Fitr',
  avurudu: 'Sinhala & Tamil New Year',
  vesak: 'Vesak',
  deepavali: 'Deepavali',
  rain: 'Rainy season',
}

const shift = (date, days) => new Date(Date.parse(date) + days * day).toISOString().slice(0, 10)
const event = (id, name, theme, start, end, priority, annual = false) => ({
  id,
  name,
  theme,
  design: 'classic',
  start,
  end,
  priority,
  annual,
  enabled: true,
  messages: ['', '', ''],
})

// The annual anchor year is used only for the date fields. Moving dates have their own IDs.
const defaults = [
  event('christmas', 'Christmas', 'christmas', '2026-12-15', '2026-12-31', 10, true),
  event('newyear', 'New Year', 'newyear', '2026-01-01', '2026-01-03', 10, true),
  event('avurudu', 'Sinhala & Tamil New Year', 'avurudu', '2026-04-01', '2026-04-16', 10, true),
  event('rain', 'Rainy season', 'rain', '2026-06-01', '2026-06-30', 10, true),
  ...Object.entries(festivals).flatMap(([year, dates]) =>
    dates.map((md, i) => {
      const anchor = year + '-' + md
      const theme = i ? 'deepavali' : 'vesak'
      return event(
        theme + '-' + year,
        i ? 'Deepavali' : 'Vesak',
        theme,
        shift(anchor, -2),
        shift(anchor, 2),
        40,
      )
    }),
  ),
  ...ramadan.flatMap(([start, eid]) => [
    event('ramadan-' + start, 'Ramadan', 'ramadan', start, shift(eid, -1), 30),
    event('eid-' + eid, 'Eid al-Fitr', 'eid', eid, eid, 50),
  ]),
]
const originals = new Map(defaults.map((row) => [row.id, row]))
export const isBuiltIn = (id) => originals.has(id)
export const blankEvent = (date) => event('', '', 'newyear', date, date, 80)

const realDate = (s) =>
  typeof s === 'string' &&
  /^[1-9]\d{3}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  shift(s, 0) === s
export function validateEvent(row) {
  if (!row || typeof row.name !== 'string' || !row.name.trim() || row.name.trim().length > 60)
    return 'Enter an event name up to 60 characters.'
  if (typeof row.theme !== 'string' || !Object.hasOwn(themeNames, row.theme)) return 'Select an animation.'
  if (row.design !== undefined && designFor(row.theme, row.design).id !== row.design)
    return 'Choose a design for this theme.'
  if (typeof row.annual !== 'boolean' || typeof row.enabled !== 'boolean') return 'Check the event switches.'
  if (!realDate(row.start) || !realDate(row.end)) return 'Enter valid start and end dates.'
  if (row.start > row.end) return 'End date must be on or after the start date.'
  if (row.annual) {
    if ([row.start, row.end].some((d) => d.endsWith('02-29')))
      return 'Choose a date that occurs every year or turn off yearly repeat.'
    const yearGap = Number(row.end.slice(0, 4)) - Number(row.start.slice(0, 4))
    if (yearGap > 1 || (yearGap === 1 && row.end.slice(4) >= row.start.slice(4)))
      return 'A yearly event must finish before its next start date.'
  }
  if (!Number.isInteger(row.priority) || row.priority < 1 || row.priority > 100)
    return 'Priority must be a whole number from 1 to 100.'
  if (
    !Array.isArray(row.messages) ||
    row.messages.length !== 3 ||
    row.messages.some((s) => typeof s !== 'string' || s.length > 44)
  )
    return 'Each greeting can have up to 44 characters.'
  return ''
}

export function eventDates(row, year) {
  if (!row.annual) return { start: row.start, end: row.end }
  const start = row.start.slice(4),
    end = row.end.slice(4)
  return { start: year + start, end: Number(year) + Number(end < start) + end }
}
export const forYear = (row, year) =>
  row.annual || (row.start.slice(0, 4) <= year && row.end.slice(0, 4) >= year)
function includes(row, date) {
  if (!row.annual) return row.start <= date && date <= row.end
  const start = row.start.slice(5),
    end = row.end.slice(5),
    md = date.slice(5)
  return start <= end ? start <= md && md <= end : md >= start || md <= end
}

// Save only differences from the bundled calendar. A future release can supply new years.
export function calendarRows(config) {
  const rows = new Map(originals)
  if (Array.isArray(config?.changes))
    for (const row of config.changes) {
      if (
        typeof row?.id === 'string' &&
        (isBuiltIn(row.id) || /^SEASON-\d+$/.test(row.id)) &&
        !validateEvent(row)
      )
        rows.set(row.id, { design: 'classic', ...row })
    }
  return [...rows.values()]
}
function weight(row, date) {
  // Keep the original Christmas and first-fast exceptions within their enabled windows.
  if (row.id === 'christmas' && row.priority === 10 && ['12-24', '12-25'].includes(date.slice(5))) return 60
  if (row.id.startsWith('ramadan-') && row.priority === 30 && row.start === date) return 60
  return row.priority
}
export function eventsOn(date, config) {
  if (!realDate(date) || config?.enabled === false) return []
  return calendarRows(config)
    .filter((row) => row.enabled && includes(row, date))
    .sort((a, b) => weight(b, date) - weight(a, date) || a.id.localeCompare(b.id, 'en'))
}
export const seasonOn = (date, config) => eventsOn(date, config)[0]?.theme || null

export function saveCalendar(config, action, next) {
  const current = config ?? { enabled: true, revision: 0, changes: [] }
  if (action.revision !== current.revision)
    throw Error('Calendar changed in another tab. Close and reopen the editor to review the latest dates.')
  const calendar = { ...current, revision: current.revision + 1 }
  if (action.mode === 'master') {
    if (typeof action.enabled !== 'boolean') throw Error('Choose whether to show seasonal animations.')
    calendar.enabled = action.enabled
    return {
      calendar,
      ref: 'Customer website',
      event: action.enabled ? 'Seasonal animations enabled' : 'Seasonal animations disabled',
    }
  }
  const existing = calendarRows(current).find((row) => row.id === action.id)
  const create = action.mode === 'create'
  if (!existing && !create) throw Error('Calendar event not found.')
  const id = create ? next('SEASON') : existing.id
  calendar.changes = current.changes.filter((row) => row.id !== id)
  let candidate
  if (create || action.mode === 'edit') candidate = action.row
  else if (action.mode === 'design' && typeof action.design === 'string')
    candidate = { ...existing, design: action.design }
  else if (action.mode === 'toggle') candidate = { ...existing, enabled: action.enabled }
  else if ((action.mode === 'restore' && isBuiltIn(id)) || (action.mode === 'delete' && !isBuiltIn(id))) {
    return { calendar, ref: id, event: (isBuiltIn(id) ? 'Restored ' : 'Removed ') + existing.name }
  } else throw Error('Invalid calendar action.')
  const problem = validateEvent(candidate)
  if (problem) throw Error(problem)
  const { name, theme, start, end, priority, annual, enabled, messages } = candidate
  const row = {
    id,
    name: name.trim(),
    theme,
    design: candidate.design ?? 'classic',
    start,
    end,
    priority,
    annual,
    enabled,
    messages: messages.map((s) => s.trim()),
  }
  calendar.changes.push(row)
  if (action.mode === 'design')
    return {
      calendar,
      ref: id,
      event: 'Changed ' + row.name + ' design to ' + designFor(theme, row.design).name,
    }
  const label =
    action.mode === 'toggle' ? (enabled ? 'Enabled ' : 'Disabled ') : create ? 'Added ' : 'Updated '
  return { calendar, ref: id, event: label + row.name + ' · ' + start + ' – ' + end }
}

export const greetings = {
  christmas: ['Merry Christmas', 'සුබ නත්තලක්', 'இனிய கிறிஸ்துமஸ்'],
  ramadan: ['Ramadan Kareem', 'රාමසාන් කරීම්', 'ரமலான் கரீம்'],
  eid: ['Eid Mubarak', 'ඊද් මුබාරක්', 'ஈத் முபாரக்'],
  deepavali: ['Happy Deepavali', 'සුබ දීපාවලියක්', 'இனிய தீபாவளி'],
  vesak: ['Peaceful Vesak', 'පින්බර වෙසක් මංගල්‍යයක්', 'இனிய வெசாக்'],
  avurudu: ['Happy Sinhala & Tamil New Year', 'සුබ අලුත් අවුරුද්දක්', 'இனிய புத்தாண்டு'],
  newyear: ['Happy New Year', 'සුබ නව වසරක්', 'இனிய புத்தாண்டு'],
  rain: ['Drive safely in the rain', 'වැස්සේ පරිස්සමෙන් යන්න', 'மழையில் கவனமாக ஓட்டுங்கள்'],
}

// A shareable art preview can change only the current illustration. Never override the business clock.
export function readPreview(search) {
  const key = new URLSearchParams(search).get('previewSeason')
  return key && Object.hasOwn(greetings, key) ? key : null
}

export function previewEvent(search) {
  const theme = readPreview(search)
  if (!theme) return null
  return { theme, design: designFor(theme, new URLSearchParams(search).get('previewDesign')).id }
}

export function watchCalendarDate(onChange, page = document, browser = window, now = Date.now) {
  let timer
  function refresh() {
    browser.clearTimeout(timer)
    if (page.hidden) return
    const time = now()
    onChange(localDate(time))
    timer = browser.setTimeout(refresh, untilMidnight(time) + 25)
  }
  refresh()
  page.addEventListener('visibilitychange', refresh)
  browser.addEventListener('pageshow', refresh)
  browser.addEventListener('focus', refresh)
  return () => {
    browser.clearTimeout(timer)
    page.removeEventListener('visibilitychange', refresh)
    browser.removeEventListener('pageshow', refresh)
    browser.removeEventListener('focus', refresh)
  }
}

export const watchSeason = (set, ...args) => watchCalendarDate((date) => set(seasonOn(date)), ...args)
