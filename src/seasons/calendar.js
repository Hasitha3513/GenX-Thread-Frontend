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

export function seasonOn(date) {
  const year = date.slice(0, 4)
  const md = date.slice(5)
  if (md === '12-24' || md === '12-25') return 'christmas'
  // Make the first fast visible if it falls at the edge of another festival window.
  if (ramadan.some(([start]) => date === start)) return 'ramadan'
  if (festivals[year]) {
    const [vesak, lights] = festivals[year]
    const daysFrom = (anchor) => (Date.parse(date) - Date.parse(year + '-' + anchor)) / day
    if (Math.abs(daysFrom(lights)) <= 2) return 'deepavali'
    if (Math.abs(daysFrom(vesak)) <= 2) return 'vesak'
  }
  for (const [start, eid] of ramadan) {
    if (date === eid) return 'eid'
    if (date >= start && date < eid) return 'ramadan'
  }
  if (md >= '12-15') return 'christmas'
  if (md <= '01-03') return 'newyear'
  if (md >= '04-01' && md <= '04-16') return 'avurudu'
  if (md.startsWith('06-')) return 'rain'
  return null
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

export function watchSeason(onChange, page = document, browser = window, now = Date.now) {
  let timer
  function refresh() {
    browser.clearTimeout(timer)
    if (page.hidden) return
    const time = now()
    onChange(seasonOn(localDate(time)))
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
