import React, { useState } from 'react'
import { Publish, FitRequest, Suggestions, Amendments, Funnel } from '../review/Shop'
import { t } from '../suite/locale'
import { exactVariant } from './trade.js'
import { catalogue } from '../../catalogue'
import {
  Board,
  Entry,
  Table,
  Act,
  txt,
  sku,
  num,
  when,
  note,
  select,
  records,
  useApp,
  dateKey,
  money,
  label,
} from './Board'
import { listing, matches, remaining } from './trade'
function Mapping() {
  const { db } = useApp()
  return (
    <>
      <Publish />
      <Table
        headers="Model ID|Public tyre|ERP SKU|Readiness"
        rows={catalogue.map((m) => {
          const { p, state } = listing(db, m, dateKey())
          return [m.id, label(m), p?.id || '—', state]
        })}
        actions={([model]) => {
          const m = catalogue.find((x) => x.id === model),
            options = db.products.filter((p) => exactVariant(m, p))
          return options.length ? (
            <Act
              op="Map variant"
              params={{ model }}
              fields={[
                select('sku', 'Matching stock', options, (p) => label(p) + ' · ' + p.id),
                note('Source / verification'),
              ]}
            />
          ) : (
            <small>Add matching stock</small>
          )
        }}
      />
    </>
  )
}
const vehicle = [
  txt('make', 'Make'),
  txt('model', 'Model'),
  num('year', 'Year', 2024, 1900, 2100),
  txt('variant', 'Variant / trim'),
  ['axle', 'Axle', ['Front', 'Rear', 'Trailer']],
]
export function Lookup() {
  const { db } = useApp(),
    [q, set] = useState(null),
    found = q
      ? matches(db, q).filter((x) =>
          db.products.some((p) => p.id === x.sku && p.active && !p.verify && x.size === p.size),
        )
      : []
  return (
    <details
      id="verified-vehicle"
      className="panel"
      open={(typeof location !== 'undefined' && location.hash === '#fitment') || undefined}
    >
      <summary>{t('Find a verified tyre size by vehicle')}</summary>
      <Suggestions fields={vehicle} set={set} />
      <FitRequest />
      {q && !found.length && <p>{t('No verified match. Ask the shop to check your vehicle details.')}</p>}
      {found.map((r) => {
        const p = db.products.find((p) => p.id === r.sku)
        return (
          <p key={r.id}>
            <b>{r.size}</b> · {r.source} · Checked {r.verified}{' '}
            {p?.active && !p.verify && p.size === r.size && (
              <a className="btn" href={'/store/?sku=' + encodeURIComponent(r.sku)}>
                View tyre
              </a>
            )}
          </p>
        )
      })}
    </details>
  )
}
function Fitment() {
  const { db, user } = useApp()
  return (
    <>
      {user.role === 'Manager' && (
        <Entry
          op="Verify fitment"
          fields={[
            ...vehicle,
            ['through', 'Through year (optional)', 'number', '', { min: 1900, max: 2100, optional: true }],
            sku(db),
            txt('source', 'Manufacturer reference'),
            when('verified', 'Checked on'),
          ]}
        />
      )}
      <Lookup />
      <Table
        headers="Ref|Vehicle|Variant|Axle|Size|Source|Checked"
        rows={records(db, 'fitment')
          .filter((r) => r.active)
          .map((r) => [
            r.id,
            [r.make, r.model, r.year + (r.through > r.year ? '–' + r.through : '')].join(' '),
            r.variant,
            r.axle,
            r.size,
            r.source,
            r.verified,
          ])}
        actions={
          user.role === 'Manager' ? ([id]) => <Act op="Withdraw fitment" params={{ id }} /> : undefined
        }
      />
    </>
  )
}
function Versions() {
  const { db } = useApp()
  return (
    <Table
      headers="Quote|Version|Customer|Amount|State|Accepted|Reserved until"
      rows={db.docs
        .filter((d) => d.type === 'Quote')
        .map((d) => [
          d.id,
          'V' + (d.version || 1) + (d.previous ? ' from ' + d.previous : ''),
          d.name,
          money(d.total),
          d.status,
          d.signoff?.time || '—',
          d.reservedUntil || '—',
        ])}
      actions={([id]) => {
        const d = db.docs.find((d) => d.id === id)
        return (
          d.status === 'Open' && (
            <Act
              op="Issue revision"
              params={{ id }}
              fields={[
                select(
                  'sku',
                  'Line to change',
                  d.lines,
                  (l) => l.label + ' · ' + money(l.price) + ' × ' + l.qty,
                ),
                num('price', 'New unit price', d.lines[0].price, 1),
                num('qty', 'New quantity', d.lines[0].qty, 1),
                when('expiry', 'New expiry', dateKey(7)),
                note(),
              ]}
            />
          )
        )
      }}
    />
  )
}
export function Trips({ d, customer = false }) {
  const retry = d.retries?.at(-1)
  return (
    <div className="stack">
      <strong>
        {d.confirmation || 'Standard proof'}{' '}
        {customer && d.code && d.status !== 'Completed' ? ' · Demo code ' + d.code : ''}
      </strong>
      {retry && d.status !== 'Completed' && (
        <small>
          Retry {retry.day} · {retry.time} · {retry.agent}
        </small>
      )}
      {d.trips?.map((t, i) => (
        <small key={i}>
          {t.day} · {t.qty} × {t.sku} · {t.serials.join(', ')} · Fee {money(t.fee)} · Received {money(t.paid)}
          {t.posting && <> · Accepted {money(t.posting.net + t.posting.tax)} including tax · Freight at final handover</>}
        </small>
      ))}
      {!!d.trips?.length &&
        d.lines.map((l) => (
          <small key={l.id}>
            {l.label} · {remaining(d, l)} remaining
          </small>
        ))}
    </div>
  )
}
function Deliveries() {
  const { db } = useApp()
  return (
    <>
      {db.docs
        .filter((d) => d.delivery === 'Delivery' && d.status !== 'Cancelled')
        .map((d) => (
          <div key={d.id} className="panel stack">
            <b>
              {d.id} · {d.name} · {d.route}
            </b>
            <Trips d={d} />
            <div className="row wrap">
              {!['On road', 'Delivered'].includes(d.route) && (
                <Act
                  op="Set handover"
                  params={{ id: d.id }}
                  fields={[['method', 'Confirmation', ['Signature', 'OTP']]]}
                />
              )}{' '}
              {d.route === 'Failed' && (
                <Act
                  op="Plan retry"
                  params={{ id: d.id }}
                  fields={[
                    select(
                      'agent',
                      'Responsible agent',
                      db.agents.filter((x) => x.active),
                    ),
                    when('day', 'Retry date', dateKey(1)),
                    ['time', 'Appointment', 'time', '09:00'],
                  ]}
                />
              )}
            </div>
          </div>
        ))}
    </>
  )
}
export function Trade() {
  return (
    <Board
      title="Sales fulfilment"
      subtitle="Link the public catalogue to stock and follow orders to handover."
      panels={[
        [
          'Catalogue',
          'Match the exact pattern, size, construction and rating. Unavailable variants stay on enquiry.',
          Mapping,
        ],
        [
          'Changes',
          'Review customer amendments. The buyer confirms before replacement.',
          Amendments,
          ['Sales'],
        ],
        ['Store activity', 'Local event counts', Funnel, ['Sales']],
        ['Fitment', 'Only a manager can verify vehicle specifications.', Fitment],
        ['Revisions', 'A revised offer needs customer acceptance before conversion.', Versions, ['Sales']],
        [
          'Handover',
          'Set proof before dispatch. Use Area deliveries to record part trips. Cash and fee settle on the last trip. Codes are local demos.',
          Deliveries,
          ['Sales'],
        ],
      ]}
    />
  )
}
