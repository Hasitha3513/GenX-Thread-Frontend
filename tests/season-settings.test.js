import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blankEvent,
  calendarRows,
  eventsOn,
  eventDates,
  forYear,
  seasonOn,
  previewEvent,
  themeNames,
  validateEvent,
} from '../src/seasons/calendar.js'
import { designs } from '../src/seasons/designs.js'
import { readCalendar, watchStorefront, workspaceKey } from '../src/seasons/storefront.js'
import { seed, transact, profile } from '../src/commerce/domain.js'
import { newBranch } from '../src/commerce/suite/management.js'
import { canOpen, permit } from '../src/commerce/access.js'

const manager = { id: 'admin', role: profile.admin.role }
const day = '2026-12-29'
const sample = {
  ...blankEvent(day),
  name: 'Opening week',
  theme: 'deepavali',
  messages: ['New arrivals', 'නව පැමිණීම්', 'புதிய வரவுகள்'],
}
function run(db, mode, fields = {}, user = manager) {
  return transact(
    db,
    user,
    { type: 'seasonSettings', revision: db.seasonCalendar?.revision ?? 0, mode, ...fields },
    day,
  )
}
const row = (db, id) => calendarRows(db.seasonCalendar).find((r) => r.id === id)

test('only managers can open or change the shared website calendar, independent of finance', () => {
  const db = seed()
  for (const role of ['Accounts', 'Sales', 'Agent', 'Inventory', 'Customer']) {
    const user = { id: 'other', role }
    assert.equal(canOpen(role, 'settings/seasons', db), false)
    assert.equal(permit(user, 'seasonSettings'), false)
    assert.throws(() => run(db, 'master', { enabled: false }, user), /permitted/)
  }
  assert.throws(
    () => run(newBranch(db, 'BR2', 'Demo', 'Road', 50), 'master', { enabled: false }),
    /workspace calendar/,
  )
  assert.ok(canOpen(manager.role, 'settings', db))
  db.closedThrough = '2026-12-31'
  const { db: updated } = run(db, 'master', { enabled: false })
  assert.equal(updated.history[0].user, 'admin')
  assert.match(updated.history[0].event, /disabled/)
  for (const key of [
    'products',
    'cash',
    'docs',
    'journals',
    'customers',
    'settings',
    'points',
    'closedThrough',
  ])
    assert.deepEqual(updated[key], db[key])
  assert.equal(seasonOn(day, updated.seasonCalendar), null)
  assert.equal(seasonOn(day, db.seasonCalendar), 'christmas')
})

test('one dated festival can move without changing next year, then be toggled and restored', () => {
  const original = seed()
  const id = 'deepavali-2027'
  const changed = run(original, 'edit', {
    id,
    row: { ...row(original, id), start: '2027-11-01', end: '2027-11-03' },
  }).db
  const when = (db, date) => seasonOn(date, db.seasonCalendar)
  assert.equal(when(changed, '2027-10-28'), null)
  assert.equal(when(changed, '2027-11-01'), 'deepavali')
  assert.equal(when(changed, '2027-11-03'), 'deepavali')
  assert.equal(when(changed, '2027-11-04'), null)
  assert.equal(when(changed, '2028-10-17'), 'deepavali')
  const off = run(changed, 'toggle', { id, enabled: false }).db
  assert.equal(when(off, '2027-11-03'), null)
  assert.equal(when(run(off, 'toggle', { id, enabled: true }).db, '2027-11-03'), 'deepavali')
  assert.throws(() => run(off, 'delete', { id }), /Invalid/)
  const reset = run(off, 'restore', { id }).db
  assert.equal(when(reset, '2027-10-28'), 'deepavali')
  assert.deepEqual(reset.seasonCalendar.changes, [])
  assert.equal(when(run(reset, 'toggle', { id: 'christmas', enabled: false }).db, '2026-12-25'), null)
})

test('create, preview, override, edit and delete custom events with all greetings and an audit trail', () => {
  const db = seed()
  const created = run(db, 'create', { row: { ...sample, id: 'christmas', other: 'not stored' } })
  assert.match(created.ref, /^SEASON-\d+$/)
  const next = JSON.parse(JSON.stringify(created.db))
  const [first, second] = eventsOn(day, next.seasonCalendar)
  assert.equal(first.id, created.ref)
  assert.equal(first.other, undefined)
  assert.deepEqual(first.messages, sample.messages)
  assert.equal(second.id, 'christmas')
  assert.equal(seasonOn('2026-12-30', next.seasonCalendar), 'christmas')
  const off = run(next, 'master', { enabled: false }).db
  assert.equal(eventsOn(day, off.seasonCalendar).length, 0)
  const back = run(off, 'master', { enabled: true }).db
  assert.equal(seasonOn(day, back.seasonCalendar), 'deepavali')
  const edited = run(back, 'edit', { id: first.id, row: { ...first, priority: 1 } }).db
  assert.equal(seasonOn(day, edited.seasonCalendar), 'christmas')
  assert.equal(edited.history[0].ref, first.id)
  const deleted = run(edited, 'delete', { id: first.id }).db
  assert.equal(row(deleted, first.id), undefined)
  assert.equal(seasonOn(day, deleted.seasonCalendar), 'christmas')
  assert.throws(() => run(deleted, 'edit', { id: first.id, row: first }), /not found/)
})

test('invalid inputs and conflicting edits never publish a partial calendar', () => {
  const db = seed()
  for (const invalid of [
    { end: '2026-12-28' },
    { start: '2026-02-30' },
    { name: ' ' },
    { theme: 'constructor' },
    { theme: 'external' },
    { annual: 'no' },
    { priority: 0 },
    { priority: 5.2 },
    { priority: 101 },
    { enabled: 1 },
    { messages: ['A'] },
    { messages: ['a'.repeat(45), '', ''] },
    { annual: true, start: '2024-02-29', end: '2024-03-01' },
    { annual: true, start: '2025-12-29' },
  ]) {
    const candidate = { ...sample, ...invalid }
    assert.ok(validateEvent(candidate))
    assert.throws(() => run(db, 'create', { row: candidate }))
  }
  assert.equal(db.seasonCalendar, undefined)
  const changed = run(db, 'create', { row: sample }).db
  assert.throws(() => run(changed, 'toggle', { id: 'christmas', enabled: false, revision: 0 }), /another tab/)
  assert.equal(row(changed, 'christmas').enabled, true)
})

test('yearly December to January ranges and multi-year lunar periods are selectable in each year', () => {
  const row = { ...sample, annual: true, end: '2027-01-01' }
  const { db } = run(seed(), 'create', { row })
  for (const date of ['2026-12-29', '2027-01-01', '2039-12-31', '2040-01-01'])
    assert.equal(seasonOn(date, db.seasonCalendar), 'deepavali')
  assert.equal(seasonOn('2040-01-02', db.seasonCalendar), 'newyear')
  assert.deepEqual(eventDates(row, 2039), { start: '2039-12-29', end: '2040-01-01' })
  const crossing = calendarRows().find((r) => r.id === 'ramadan-2030-12-26')
  assert.ok(forYear(crossing, 2030) && forYear(crossing, 2031) && !forYear(crossing, 2032))
  assert.equal(calendarRows().filter((r) => forYear(r, 2027)).length, 8)
})

test('an open customer page reacts to admin storage changes and never seeds the ERP', () => {
  const browser = new EventTarget(),
    page = new EventTarget()
  let data = null
  browser.localStorage = {
    getItem: (key) => {
      assert.equal(key, workspaceKey)
      return data
    },
  }
  browser.clearTimeout = () => {}
  browser.setTimeout = () => 1
  const log = []
  const stop = watchStorefront(
    (event) => log.push(event?.name),
    page,
    browser,
    () => Date.parse(day + 'T04:00:00Z'),
  )
  const change = (key) => browser.dispatchEvent(Object.assign(new Event('storage'), { key }))
  assert.equal(log.at(-1), 'Christmas')
  assert.equal(data, null)
  data = JSON.stringify(run(seed(), 'create', { row: sample }).db)
  change('other')
  assert.equal(log.length, 1)
  change(workspaceKey)
  assert.equal(log.at(-1), sample.name)
  data = JSON.stringify({ seasonCalendar: { enabled: false } })
  change(workspaceKey)
  assert.equal(log.at(-1), undefined)
  data = null
  change(null)
  assert.equal(log.at(-1), 'Christmas')
  stop()
  change(workspaceKey)
  assert.equal(log.length, 4)
  assert.equal(
    readCalendar({
      get localStorage() {
        throw new Error('blocked')
      },
    }),
    undefined,
  )
})

test('all theme designs round-trip through an event and an isolated artwork preview', () => {
  assert.deepEqual(Object.keys(designs).sort(), Object.keys(themeNames).sort())
  for (const [theme, list] of Object.entries(designs)) {
    assert.equal(list.length, theme === 'christmas' ? 5 : 3)
    assert.equal(new Set(list.map((d) => d.id)).size, list.length)
    assert.equal(list[0].id, 'classic')
    for (const { id: design } of list) {
      const result = run(seed(), 'create', { row: { ...sample, theme, design } })
      const [saved] = eventsOn(day, JSON.parse(JSON.stringify(result.db.seasonCalendar)))
      assert.equal(saved.id, result.ref)
      assert.equal(saved.design, design)
      assert.deepEqual(previewEvent('?previewSeason=' + theme + '&previewDesign=' + design), {
        theme,
        design,
      })
    }
  }
  assert.equal(previewEvent('?previewDesign=tree'), null)
  assert.equal(previewEvent('?previewSeason=constructor&previewDesign=tree'), null)
  for (const bad of ['tree', 'constructor', '__proto__', '<test>', '']) {
    assert.deepEqual(previewEvent('?previewSeason=rain&previewDesign=' + bad), {
      theme: 'rain',
      design: 'classic',
    })
  }
})
test('changing artwork preserves a legacy calendar and never mixes designs between events', () => {
  const db = seed()
  const old = {
    ...row(db, 'christmas'),
    name: 'Festive sale',
    start: '2026-12-20',
    enabled: false,
    messages: sample.messages,
  }
  delete old.design
  db.seasonCalendar = { enabled: true, revision: 4, changes: [old] }
  assert.equal(row(db, old.id).design, 'classic')
  const fields = { id: old.id, design: 'bells' }
  const changed = run(db, 'design', fields).db
  assert.deepEqual(row(changed, old.id), { ...old, design: 'bells' })
  assert.match(changed.history[0].event, /Festive sale.*Golden bells/)
  assert.equal(eventsOn(day, changed.seasonCalendar).length, 0)
  const on = run(changed, 'toggle', { id: old.id, enabled: true }).db
  assert.equal(eventsOn(day, on.seasonCalendar)[0].design, 'bells')
  const custom = run(on, 'create', { row: { ...sample, theme: 'christmas', design: 'tree' } })
  assert.deepEqual(
    eventsOn(day, custom.db.seasonCalendar).map((e) => e.design),
    ['tree', 'bells'],
  )
  const edited = run(custom.db, 'edit', {
    id: custom.ref,
    row: { ...row(custom.db, custom.ref), design: 'sleigh' },
  }).db
  assert.deepEqual(
    eventsOn(day, edited.seasonCalendar).map((e) => e.design),
    ['sleigh', 'bells'],
  )
  const restored = run(edited, 'restore', { id: old.id }).db
  assert.equal(row(restored, old.id).design, 'classic')
  assert.equal(row(restored, custom.ref).design, 'sleigh')
})
test('design shortcuts reject unauthorized users, stale data and cross-theme artwork', () => {
  const db = seed()
  const fields = { id: 'christmas', design: 'frost' }
  assert.throws(() => run(db, 'design', fields, { id: 'sales', role: 'Sales' }), /permitted/)
  assert.throws(() => run(db, 'design', { ...fields, revision: 1 }), /another tab/)
  for (const design of [null, undefined, 'skyline', '__proto__', 'constructor', '', 9, {}]) {
    assert.throws(() => run(db, 'design', { ...fields, design }))
  }
  assert.throws(() => run(db, 'create', { row: { ...sample, design: 'tree' } }), /design/)
  assert.equal(db.seasonCalendar, undefined)
})
