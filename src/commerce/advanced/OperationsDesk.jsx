import React, { useState } from 'react'
import { Desk, Field, Table, useApp, Act, dateKey } from '../suite/kit'
import { authorized, reader, sources, tickets } from '../../domain/operations/model.ts'
import { flows, operationName } from '../../domain/operations/registry.ts'
import { ClipboardCheck, Clock3, ShieldCheck, ArrowRight } from 'lucide-react'
import './operations.css'

const note = (label = 'Evidence or reason') => ['note', label, 'textarea', '', { maxLength: 300 }]
function fields(flow, db) {
  return [
    ['reference', 'Unique reference', 'text', '', { maxLength: 48 }],
    ...flow.fields.map((f) => {
      if (f.source)
        return [
          f.key,
          f.label,
          [
            ['', 'Select record'],
            ...sources(db, f.source).map((x) => [
              x.id,
              [x.id, x.name || x.code || x.login || x.period].filter(Boolean).join(' · '),
            ]),
          ],
        ]
      if (f.options) return [f.key, f.label, [['', 'Choose'], ...f.options]]
      if (f.kind === 'number') return [f.key, f.label, 'number', '', { min: f.min, max: f.max }]
      return [
        f.key,
        f.label,
        f.kind,
        f.kind === 'date' ? dateKey() : f.kind === 'month' ? dateKey().slice(0, 7) : '',
        { maxLength: f.kind === 'textarea' ? 4000 : 140 },
      ]
    }),
    note('Supporting evidence · use fictional references'),
  ]
}
function Evidence({ flow, t }) {
  return (
    <div className="stack ops-evidence">
      <p>
        {flow.name} · {t.reference} · {t.status}
      </p>
      <dl>
        {flow.fields.map((f) => (
          <div key={f.key}>
            <dt>{f.label}</dt>
            <dd>{t.values[f.key]}</dd>
          </div>
        ))}
      </dl>
      <h3>Result at submission</h3>
      <dl>
        {Object.entries(t.result).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
      <p>
        {t.date} · {t.user} · {t.note}
      </p>
      {t.reviewed && (
        <p>
          {t.reviewed} · {t.reviewer || t.user} · {t.reason}
        </p>
      )}
      {t.closed && (
        <p>
          {t.closed} · {t.closedBy} · {t.closingNote}
        </p>
      )}
    </div>
  )
}
export default function OperationsDesk({ subscriber, embedded = false, initial = 'Workflow' }) {
  const { db, user, show } = useApp()
  const visible = flows.filter((x) => authorized(x, { ...user, subscriber }))
  const [area, setArea] = useState('All areas'),
    [flowId, choose] = useState(''),
    [mode, view] = useState(initial),
    [q, search] = useState('')
  const areas = ['All areas', ...new Set(visible.map((x) => x.area))]
  const options = visible.filter(
    (x) =>
      (area === 'All areas' || x.area === area) &&
      (x.id + ' ' + x.name + ' ' + x.area).toLowerCase().includes(q.trim().toLowerCase()),
  )
  const flow = options.find((x) => x.id === flowId) || options[0]
  const all = tickets(db).filter((r) => visible.some((f) => f.id === r.flow) && reader(r, user))
  const waiting = all.filter((r) => r.status === 'Pending'),
    review = waiting.filter((r) => r.user !== user.id)
  const followUps = all
    .filter((r) => r.status === 'Approved' && r.values.paper && r.user === user.id)
    .sort((a, b) => a.values.due.localeCompare(b.values.due))
  const rows = (
    mode === 'Follow-ups'
      ? followUps
      : mode === 'Workflow'
        ? all.filter((r) => r.flow === flow?.id)
        : mode === 'My reviews'
          ? review
          : all.filter((r) => r.user === user.id)
  ).filter((r) => options.some((f) => f.id === r.flow))
  const missing = flow?.fields.find((f) => f.source && !sources(db, f.source).length)
  const actions = ([id]) => {
    const t = rows.find((x) => x.id === id)
    const def = visible.find((f) => f.id === t.flow)
    const own = user.id === t.user,
      params = { id, status: t.status },
      info = <Evidence t={t} flow={def} />
    return (
      <>
        <button className="btn" onClick={() => show(t.reference, info, true)}>
          Evidence
        </button>
        {t.status === 'Pending' &&
          (own ? (
            <Act op={operationName(def, 'Withdraw')} params={params} fields={[note()]}>
              Withdraw
            </Act>
          ) : (
            <Act
              op={operationName(def, 'Review')}
              params={params}
              info={info}
              wide
              fields={[
                ['decision', 'Decision', [['', 'Choose'], 'Approved', 'Declined']],
                note('Review evidence'),
              ]}
            >
              Review
            </Act>
          ))}
        {t.status === 'Approved' && !def.permanent && t.reviewer !== user.id && (!t.values.paper || own) && (
          <Act
            op={operationName(def, 'Close')}
            params={params}
            fields={[note('Closure or release evidence')]}
            info={info}
            wide
          >
            {t.values.paper ? 'Complete action' : 'Close record'}
          </Act>
        )}
      </>
    )
  }
  const content = (
    <div className="control-desk">
      <div className="control-banner">
        {[
          ['Workflow', ClipboardCheck, 'Available workflows', visible.length],
          ['Follow-ups', Clock3, 'My follow-ups', followUps.length],
          ['My reviews', Clock3, 'For my review', review.length],
          ['My requests', ShieldCheck, 'My requests', all.filter((r) => r.user === user.id).length],
        ].map(([key, Icon, name, count]) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => {
              view(key)
              setArea('All areas')
              search('')
            }}
          >
            <Icon aria-hidden />
            <span>
              {name}
              <strong>{count}</strong>
            </span>
            <ArrowRight aria-hidden />
          </button>
        ))}
      </div>
      <section className="panel stack">
        <div className="control-filters">
          <Field
            title="Business area"
            aria-label="Business area"
            options={areas}
            value={area}
            onChange={(e) => {
              setArea(e.target.value)
              choose('')
              search('')
            }}
          />
          <Field
            title="Find a control"
            aria-label="Find a control"
            value={q}
            placeholder="Name or ID"
            onChange={(e) => search(e.target.value)}
          />
          {mode === 'Workflow' && !!flow && (
            <Field
              title="Control"
              aria-label="Control"
              options={options.map((x) => [x.id, x.id + ' · ' + x.name])}
              value={flow.id}
              onChange={(e) => choose(e.target.value)}
            />
          )}
        </div>
        {mode === 'Workflow' && flow && (
          <div className="control-action">
            <div>
              <small>
                {flow.area} / {flow.id}
              </small>
              <h2>{flow.name}</h2>
              <p>{flow.explain}</p>
              {missing && (
                <small>
                  Required first · {missing.label}
                  {missing.source.startsWith('M') ? ' (' + missing.source + ')' : ''}
                </small>
              )}
            </div>
            <Act
              primary
              op={operationName(flow, 'Submit')}
              fields={fields(flow, db)}
              disabled={!!missing}
              wide
              info={<p>{flow.explain} A different authorized user must review the request.</p>}
            >
              New request
            </Act>
          </div>
        )}
        {!options.length && <p>No matching controls. Try a different name or business area.</p>}
      </section>
      <h2>
        {mode === 'Workflow' ? 'Request history' : mode} · {rows.length}
      </h2>
      {rows.length ? (
        <Table
          name="Operations"
          headers={
            mode === 'Follow-ups'
              ? 'ID|Action|Reference|Due|Maker|Status'
              : 'ID|Control|Reference|Opened|Maker|Status'
          }
          rows={rows.map((r) => [
            r.id,
            mode === 'Follow-ups' ? r.values.task : visible.find((f) => f.id === r.flow).name,
            r.reference,
            mode === 'Follow-ups' ? r.values.due : r.date,
            r.user,
            mode === 'Follow-ups'
              ? r.values.due < dateKey()
                ? 'Overdue'
                : r.values.due === dateKey()
                  ? 'Due today'
                  : 'Upcoming'
              : r.status,
          ])}
          actions={actions}
        />
      ) : (
        <div className="panel">
          <p>{mode === 'Workflow' ? 'No requests in this workflow yet.' : 'No matching requests.'}</p>
        </div>
      )}
    </div>
  )
  return embedded ? (
    content
  ) : (
    <Desk title="Operations controls" note="Branch records · Local demo · Fictional data only">
      {content}
    </Desk>
  )
}
