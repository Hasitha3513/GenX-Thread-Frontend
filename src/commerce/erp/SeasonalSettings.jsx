import React, { useEffect, useState, useRef } from 'react'
import {
  CalendarDays,
  Check,
  CloudRain,
  Eye,
  ExternalLink,
  Flame,
  Flower2,
  Moon,
  PartyPopper,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react'
import { Page } from './Operations'
import { useApp, Field } from '../context'
import { Scene } from '../../seasons/Season'
import { Ornaments } from '../../seasons/Ornaments'
import { designs, designFor } from '../../seasons/designs'
import {
  calendarRows,
  blankEvent,
  eventsOn,
  eventDates,
  forYear,
  greetings,
  isBuiltIn,
  localDate,
  themeNames,
  validateEvent,
  watchCalendarDate,
} from '../../seasons/calendar'
import './seasonal-settings.css'

const icons = {
  christmas: Snowflake,
  deepavali: Flame,
  ramadan: Moon,
  eid: Sparkles,
  vesak: Flower2,
  rain: CloudRain,
  newyear: PartyPopper,
  avurudu: Sun,
}
const languages = ['English', 'සිංහල', 'தமிழ்']
const today = () => localDate(Date.now())
const yearOf = (d) => Number(d.slice(0, 4))
const pretty = (date, year = false) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
  })
function range(row) {
  const { start, end, annual } = row
  return (
    pretty(start, !annual) + (start !== end ? ' – ' + pretty(end, !annual) : '') + (annual ? ' · Yearly' : '')
  )
}
export function SettingsTabs({ seasonal = false, access = false }) {
  return (
    <nav className="season-nav" aria-label="Settings sections">
      <a href="#settings" aria-current={!seasonal && !access ? 'page' : undefined}>
        <Settings2 />
        General
      </a>
      <a href="#settings/access" aria-current={access ? 'page' : undefined}>
        <ShieldCheck />
        Users & access
      </a>
      <a href="#settings/seasons" aria-current={seasonal ? 'page' : undefined}>
        <Sparkles />
        Seasonal animations
      </a>
    </nav>
  )
}

function Switch({ label, on, toggle }) {
  return (
    <button
      type="button"
      role="switch"
      className="season-switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={() => toggle(!on)}
    >
      <i />
    </button>
  )
}

function DesignPicker({ row, pick }) {
  const choices = designs[row.theme]
  const current = designFor(row.theme, row.design)
  return (
    <div className="season-designs" role="group" aria-label="Animation design">
      <div className="between">
        <b>Design</b>
        <span aria-live="polite">{current.name}</span>
      </div>
      <div className="season-choices" style={{ '--choices': choices.length }}>
        {choices.map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.name}
            aria-label={
              item.name.toLowerCase().includes(item.label.toLowerCase())
                ? item.name
                : item.label + ' · ' + item.name
            }
            aria-pressed={item === current}
            onClick={() => pick(item.id)}
          >
            <span className="season-swatch" style={{ '--tone': item.color }}>
              <Ornaments season={row.theme} design={item.id} />
              {item === current && (
                <i>
                  <Check />
                </i>
              )}
            </span>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function ArtPreview({ row, language, change, pick }) {
  return (
    <div className="season-visual">
      <div className="between">
        <b>Website preview</b>
        <div className="season-language" role="group" aria-label="Greeting language">
          {['EN', 'සිං', 'தமிழ்'].map((name, i) => (
            <button
              type="button"
              key={name}
              aria-label={languages[i]}
              aria-pressed={i === language}
              onClick={() => change(i)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="season-picture" lang={['en', 'si', 'ta'][language]}>
        <div className="season-title" aria-hidden="true">
          Built for
          <br />
          <em>Heavy duty.</em>
        </div>
        {row && (
          <Scene
            key={row.theme}
            season={row.theme}
            design={row.design}
            messages={row.messages}
            placement="studio"
            language={language}
          />
        )}
      </div>
      {row && <DesignPicker row={row} pick={pick} />}
    </div>
  )
}

function PreviewDesign({ row, revision, language, change }) {
  const { run } = useApp()
  const [choice, pick] = useState(row.design)
  const pending = choice !== row.design
  return (
    <div className="season-try">
      <ArtPreview row={{ ...row, design: choice }} language={language} change={change} pick={pick} />
      <div className="between wrap season-design-footer">
        <a
          href={'/?previewSeason=' + row.theme + '&previewDesign=' + choice}
          target="_blank"
          rel="noopener noreferrer"
          title="See this animation with its default greeting on the homepage"
        >
          Full preview <ExternalLink />
        </a>
        {pending && (
          <div className="row">
            <button type="button" className="btn" onClick={() => pick(row.design)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn gold"
              onClick={() =>
                run(
                  { type: 'seasonSettings', mode: 'design', revision, id: row.id, design: choice },
                  'Design saved for ' + row.name,
                )
              }
            >
              Save design
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function CalendarPreview({ calendar, date, setDate, selected, clear }) {
  const [language, setLanguage] = useState(0)
  const scheduled = eventsOn(date, calendar)
  const row = selected || scheduled[0]
  return (
    <section className="panel stack season-preview" aria-label="Website preview">
      {row ? (
        <PreviewDesign
          key={[row.id, calendar.revision, selected ? 'selected' : date].join('/')}
          row={row}
          revision={calendar.revision}
          language={language}
          change={setLanguage}
        />
      ) : (
        <ArtPreview language={language} change={setLanguage} />
      )}
      <div aria-live="polite" className="season-caption">
        <h3>{row?.name || (calendar.enabled === false ? 'Animations are off' : 'Standard website')}</h3>
        <p>
          {row
            ? range(row)
            : !date
              ? 'Choose a date below.'
              : calendar.enabled === false
                ? 'Choose an event to try its designs while animations are off.'
                : 'No event on this date. Choose an event from the list to try its designs.'}
        </p>
        {selected && (
          <small>
            Event preview · {selected.enabled ? 'Enabled' : 'Disabled'}
            {!calendar.enabled ? ' · All animations are off' : ''}
          </small>
        )}
        {!selected && scheduled.length > 1 && (
          <small>
            This date also includes{' '}
            {scheduled
              .slice(1)
              .map((item) => item.name)
              .join(', ')}
            . The highest priority appears first.
          </small>
        )}
      </div>
      <div className="season-check">
        <Field
          type="date"
          title="Preview by date"
          value={date}
          min="1000-01-01"
          max="9999-12-31"
          onChange={(e) => setDate(e.target.value)}
        />
        <button type="button" className="btn" onClick={() => setDate(today())}>
          Today
        </button>
      </div>
      {selected && (
        <button className="link" onClick={clear}>
          <CalendarDays />
          Return to date preview
        </button>
      )}
    </section>
  )
}

function Editor({ initial, revision, year, done, changed }) {
  const { root, run, close } = useApp()
  const [draft, setDraft] = useState(initial)
  const [language, setLanguage] = useState(0)
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const edit = (fields) => {
    setDraft((v) => ({ ...v, ...fields }))
    setConfirm('')
    setError('')
  }
  const update = (key) => (e) => edit({ [key]: e.target.value })
  const existing = !!initial.id
  const original = isBuiltIn(initial.id)
  const stale = revision !== (root.seasonCalendar?.revision ?? 0)
  const problem = validateEvent(draft)
  function save(mode) {
    if (mode === 'create' || mode === 'edit') {
      if (problem) {
        setError(problem)
        return
      }
    }
    const removing = mode === 'delete' || mode === 'restore'
    run(
      { type: 'seasonSettings', mode, revision, id: initial.id, row: draft },
      removing ? (mode === 'delete' ? 'Event deleted' : 'Default schedule restored') : 'Seasonal event saved',
      (id) =>
        done(removing ? null : id, removing ? year : yearOf(draft.start), removing ? null : draft.start),
    )
  }
  const rivals = eventsOn(draft.start, { ...root.seasonCalendar, enabled: true }).filter(
    (row) => row.id !== draft.id,
  )
  return (
    <form
      className="stack season-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (!confirm) save(existing ? 'edit' : 'create')
      }}
    >
      <div className="season-columns">
        <div className="stack">
          <Field
            title="Event name"
            value={draft.name}
            placeholder="e.g. Anniversary week"
            required
            maxLength={60}
            onChange={update('name')}
          />
          <Field
            title="Theme"
            options={Object.entries(themeNames)}
            value={draft.theme}
            onChange={(e) => edit({ theme: e.target.value, design: 'classic' })}
          />
          <div className="season-dates">
            <Field
              title="Start date"
              type="date"
              required
              value={draft.start}
              min="1000-01-01"
              max="9999-12-31"
              onChange={update('start')}
            />
            <Field
              title="End date"
              type="date"
              required
              value={draft.end}
              min="1000-01-01"
              max="9999-12-31"
              onChange={update('end')}
            />
          </div>
          <div>
            <label className="row">
              <input
                type="checkbox"
                checked={draft.annual}
                onChange={(e) => edit({ annual: e.target.checked })}
              />
              Repeat every year
            </label>
            <small>
              {draft.annual ? 'Uses the same month and day every year.' : 'One date range only.'} Ends at
              midnight after the last day in Colombo.
            </small>
          </div>
          <div className="season-priority">
            <Field
              title="Priority"
              type="number"
              min={1}
              max={100}
              required
              value={draft.priority}
              onChange={(e) => edit({ priority: e.target.value === '' ? '' : Number(e.target.value) })}
            />
            <small>Higher values win overlapping dates. Use 61–100 to override all standard events.</small>
          </div>
          {rivals.length > 0 && (
            <small className="season-warning">
              The start date overlaps with {rivals.map((r) => r.name).join(', ')}. Check the date preview
              after saving.
            </small>
          )}
          <div className="between">
            <b>Event enabled</b>
            <Switch label="Event enabled" on={draft.enabled} toggle={(enabled) => edit({ enabled })} />
          </div>
        </div>
        <div className="stack">
          <ArtPreview
            row={draft}
            language={language}
            change={setLanguage}
            pick={(design) => edit({ design })}
          />
          <div>
            <h3>Customer greeting</h3>
            <small>Leave a field blank to use the theme greeting.</small>
          </div>
          {languages.map((label, i) => (
            <Field
              key={label}
              title={label}
              value={draft.messages[i]}
              maxLength={44}
              placeholder={greetings[draft.theme][i]}
              onFocus={() => setLanguage(i)}
              onChange={(e) =>
                edit({ messages: draft.messages.map((m, j) => (i === j ? e.target.value : m)) })
              }
            />
          ))}
        </div>
      </div>
      {(stale || error) && (
        <p role="alert" className="error">
          {stale ? 'Another tab updated this calendar. Reopen the event to review the new values.' : error}
        </p>
      )}
      {confirm ? (
        <div className="form-end between wrap">
          <strong>
            {original
              ? 'Restore all original settings for this event?'
              : 'Delete this event from the calendar?'}
          </strong>
          <div className="row wrap">
            <button type="button" className="btn" onClick={() => setConfirm('')}>
              Keep editing
            </button>
            <button type="button" className="btn dark" disabled={stale} onClick={() => save(confirm)}>
              {original ? 'Restore default' : 'Confirm delete'}
            </button>
          </div>
        </div>
      ) : (
        <div className="between wrap form-end">
          {existing && (!original || changed) ? (
            <button
              type="button"
              className="link season-remove"
              onClick={() => setConfirm(original ? 'restore' : 'delete')}
            >
              {original ? <RotateCcw /> : <Trash2 />}
              {original ? 'Restore default' : 'Delete event'}
            </button>
          ) : (
            <span />
          )}
          <div className="row wrap">
            <button type="button" className="btn" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn gold" disabled={stale}>
              Save event
            </button>
          </div>
        </div>
      )}
    </form>
  )
}

export function SeasonalSettings() {
  const { root, show, run } = useApp()
  const calendar = root.seasonCalendar ?? { enabled: true, revision: 0, changes: [] }
  const [day, setDay] = useState(today)
  const [year, setYear] = useState(() => yearOf(day))
  const [chosen, choose] = useState('')
  const [testDay, test] = useState(day)
  const previewRef = useRef()
  const rows = calendarRows(calendar)
  const years = [
    ...new Set([
      year,
      ...Array.from({ length: 12 }, (_, i) => yearOf(day) + i),
      ...rows.filter((r) => !r.annual).flatMap((r) => [yearOf(r.start), yearOf(r.end)]),
    ]),
  ].sort((a, b) => a - b)
  const active = eventsOn(day, calendar)[0]
  const liveId = year === yearOf(day) ? active?.id : null
  const items = rows
    .filter((row) => forYear(row, year))
    .sort((a, b) => {
      if (a.id === liveId) return -1
      if (b.id === liveId) return 1
      return eventDates(a, year).start.localeCompare(eventDates(b, year).start) || b.priority - a.priority
    })
  const selected = rows.find((r) => r.id === chosen)
  useEffect(
    () =>
      watchCalendarDate((now) => {
        setDay(now)
        test((prev) => (prev === day ? now : prev))
        if (testDay === day && yearOf(now) !== yearOf(day)) setYear(yearOf(now))
      }),
    [day, testDay],
  )
  function preview(id) {
    choose(id)
    const panel = previewRef.current
    if (panel && (matchMedia('(max-width: 880px)').matches || panel.getBoundingClientRect().top < 68))
      panel.scrollIntoView({ block: 'start' })
  }
  function open(row) {
    const start = year === yearOf(day) ? day : year + '-01-01'
    const initial = row ? { ...row, ...eventDates(row, year) } : blankEvent(start)
    show(
      row ? 'Edit seasonal event' : 'Add seasonal event',
      <Editor
        initial={initial}
        revision={calendar.revision}
        year={year}
        changed={calendar.changes.some((r) => r.id === row?.id)}
        done={(id, y, start) => {
          setYear(y)
          if (start) test(start)
          choose(id || '')
        }}
      />,
      true,
    )
  }
  function toggle(enabled, id) {
    run(
      { type: 'seasonSettings', mode: id ? 'toggle' : 'master', revision: calendar.revision, id, enabled },
      (id ? 'Event' : 'Seasonal animations') + (enabled ? ' enabled' : ' disabled'),
      () => choose(''),
    )
  }
  function checkDate(d) {
    test(d)
    choose('')
    if (d && yearOf(d) >= 1000) setYear(yearOf(d))
  }
  return (
    <Page title="Settings" note="Customer website · All branches in this browser.">
      <SettingsTabs seasonal />
      <section className="season-toolbar between wrap">
        <div>
          <h2>Seasonal animations</h2>
          <p>
            {pretty(day, true)} · Colombo ·{' '}
            {calendar.enabled ? (active ? 'Showing ' + active.name : 'Standard website') : 'Animations off'}
          </p>
        </div>
        <div className="row wrap">
          <div className="row season-power">
            <Switch label="Seasonal animations" on={calendar.enabled} toggle={(on) => toggle(on)} />
            {calendar.enabled ? 'On' : 'Off'}
          </div>
          <button type="button" className="btn gold" onClick={() => open(null)}>
            <Plus />
            Add event
          </button>
        </div>
      </section>
      <div className="season-layout">
        <section className="panel season-list" aria-label="Calendar events">
          <div className="between">
            <div className="row">
              <CalendarDays />
              <h3>Events</h3>
              <span>{items.length}</span>
            </div>
            <select
              aria-label="Calendar year"
              value={year}
              onChange={(e) => {
                setYear(+e.target.value)
                choose('')
                test(+e.target.value === yearOf(day) ? day : e.target.value + '-01-01')
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>
          {items.map((row) => {
            const Icon = icons[row.theme],
              live = liveId === row.id
            return (
              <div className={'season-entry' + (chosen === row.id ? ' picked' : '')} key={row.id}>
                <button
                  className="season-summary"
                  aria-label={'Preview ' + row.name}
                  aria-pressed={chosen === row.id}
                  onClick={() => preview(row.id)}
                >
                  <span className={'season-icon icon-' + row.theme}>
                    <Icon />
                  </span>
                  <span>
                    <b>
                      {row.name}
                      {live && <em>Live</em>}
                    </b>
                    <small>{range(row)}</small>
                  </span>
                </button>
                <Switch label={row.name + ' enabled'} on={row.enabled} toggle={(on) => toggle(on, row.id)} />
                <button
                  className="icon season-eye"
                  title="Preview event"
                  aria-label={'View ' + row.name + ' animation'}
                  onClick={() => preview(row.id)}
                >
                  <Eye />
                </button>
                <button
                  className="icon"
                  title="Edit event"
                  aria-label={'Edit ' + row.name}
                  onClick={() => open(row)}
                >
                  <Pencil />
                </button>
              </div>
            )
          })}
        </section>
        <div className="season-side stack" ref={previewRef}>
          <CalendarPreview
            calendar={calendar}
            selected={selected}
            date={testDay}
            setDate={checkDate}
            clear={() => choose('')}
          />
          <p>
            Events switch automatically at midnight in Sri Lanka. Saved changes appear on the homepage, tyre
            catalogue and store in this browser.
          </p>
        </div>
      </div>
    </Page>
  )
}
