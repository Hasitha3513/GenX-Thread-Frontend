import test from 'node:test'
import assert from 'node:assert/strict'
import {
  seasonOn,
  localDate,
  untilMidnight,
  readPreview,
  greetings,
  watchSeason,
} from '../src/seasons/calendar.js'

test('Colombo midnight, not browser local time or build time, changes the decoration', () => {
  for (const [date, before, after] of [
    ['2026-12-14', null, 'christmas'],
    ['2026-12-31', 'christmas', 'newyear'],
    ['2027-01-03', 'newyear', null],
    ['2027-02-07', null, 'ramadan'],
    ['2027-03-09', 'ramadan', 'eid'],
    ['2027-03-10', 'eid', null],
    ['2027-10-25', null, 'deepavali'],
    ['2027-10-30', 'deepavali', null],
  ]) {
    const midnight = Date.parse(date + 'T18:30:00.000Z')
    assert.equal(untilMidnight(midnight - 1), 1)
    assert.equal(untilMidnight(midnight), 86400000)
    assert.equal(seasonOn(localDate(midnight - 1)), before)
    assert.equal(seasonOn(localDate(midnight)), after)
  }
})

test('moving seasons use year-specific dates and handle overlaps, two fasts and December rollovers', () => {
  for (const [date, theme] of Object.entries({
    '2026-05-30': 'vesak',
    '2026-11-08': 'deepavali',
    '2026-12-29': 'christmas',
    '2027-04-14': 'avurudu',
    '2027-05-19': 'vesak',
    '2027-05-30': null,
    '2027-06-20': 'rain',
    '2027-10-28': 'deepavali',
    '2027-11-08': null,
    '2028-01-31': 'ramadan',
    '2028-10-17': 'deepavali',
    '2028-10-28': null,
    '2030-01-09': 'ramadan',
    '2030-12-25': 'christmas',
    '2030-12-27': 'ramadan',
    '2031-01-01': 'ramadan',
    '2031-01-24': 'eid',
    '2031-12-25': 'christmas',
    '2035-10-30': 'deepavali',
    '2035-11-01': 'ramadan',
    '2035-11-04': 'ramadan',
    '2035-12-01': 'eid',
    '2035-12-15': 'christmas',
    '2040-12-25': 'christmas',
  }))
    assert.equal(seasonOn(date), theme, date)
})
test('decorations have trilingual greetings and allow only known preview keys', () => {
  for (const [k, words] of Object.entries(greetings)) {
    assert.equal(readPreview('?brand=demo&previewSeason=' + k), k)
    assert.equal(words.length, 3)
    assert.ok(words.every(Boolean))
  }
  for (const value of ['constructor', '__proto__', 'toString', '<b>', '', 'other'])
    assert.equal(readPreview('?previewSeason=' + value), null)
  assert.equal(readPreview('?date=2026-12-25'), null)
})
test('an open page switches automatically, resynchronizes on wake and releases its timer', () => {
  const page = new EventTarget(),
    browser = new EventTarget()
  let clock = Date.parse('2026-12-14T18:29:59Z')
  const changes = []
  const jobs = new Map()
  let id = 0
  browser.setTimeout = (fn, ms) => {
    jobs.set(++id, { fn, ms })
    return id
  }
  browser.clearTimeout = (key) => jobs.delete(key)
  const dispose = watchSeason(
    (v) => changes.push(v),
    page,
    browser,
    () => clock,
  )
  assert.deepEqual(changes, [null])
  assert.equal(jobs.get(id).ms, 1025)
  clock += 1025
  jobs.get(id).fn()
  assert.equal(changes.at(-1), 'christmas')
  assert.equal(jobs.size, 1)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(jobs.size, 0)
  clock = Date.parse('2027-02-11T21:02:20Z')
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(changes.at(-1), 'ramadan')
  clock = Date.parse('2027-03-10T03:21:00Z')
  browser.dispatchEvent(new Event('pageshow'))
  assert.equal(changes.at(-1), 'eid')
  browser.dispatchEvent(new Event('focus'))
  assert.equal(jobs.size, 1)
  dispose()
  browser.dispatchEvent(new Event('focus'))
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(jobs.size, 0)
})
