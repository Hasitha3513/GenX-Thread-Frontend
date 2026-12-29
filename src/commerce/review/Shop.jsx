import { visibleGroup } from '../../tyreProfile.js'
import React, { useEffect, useState } from 'react'
import {
  Act,
  Field,
  Form,
  Table,
  records,
  useApp,
  when,
  num,
  note,
  money,
  dateKey,
  txt,
  select,
  label,
} from '../advanced/Board'
import { catalogue } from '../../catalogue.js'
import { PhotoField } from '../suite/Stock'
import { previewRows, pickupTimes, canChange } from './shop'
import { branches } from '../suite/management'
import { free } from '../suite/crm'
import { t } from '../suite/locale'
import { addDays } from '../orders'
export function Publish() {
  const { db, user, run, notify } = useApp(),
    [data, set] = useState(null)
  if (user.role !== 'Manager') return null
  const unlinked = catalogue.filter((p) => !db.products.some((x) => x.id === p.id && !x.verify))
  return (
    <details className="panel">
      <summary>Publish verified stock · {unlinked.length} pending</summary>
      <div className="stack">
        <p>
          Copy the variant ID below. Paste one line per tyre. Use supplier-confirmed values only. For existing
          enquiry items include corrected size and rating.
        </p>
        <Table
          headers="Variant ID|Product|Construction|Size|Rating"
          rows={unlinked.map((p) => [p.id, p.name, p.construction, p.size, p.rating])}
        />
        <form
          className="form"
          onChange={() => set(null)}
          onSubmit={(e) => {
            e.preventDefault()
            const a = Object.fromEntries(new FormData(e.currentTarget))
            try {
              set({ ...a, rows: previewRows(db, a.lines) })
            } catch (err) {
              notify(err.message, true)
            }
          }}
        >
          <Field title="Variant ID, construction, price, cost, quantity, batch, size, rating">
            <textarea rows={4} name="lines" required />
          </Field>
          <Field name="source" title="Branch approval / supplier reference" required />
          <label>
            <input type="checkbox" name="confirmed" required value="yes" /> I checked sizes, construction,
            ratings and physical stock for {db.branchName || 'Colombo'}.
          </label>
          <button className="btn dark">Preview import</button>
        </form>
        {data && (
          <>
            <Table
              headers="Tyre|Batch|Count|Retail|Cost"
              rows={data.rows.map((x) => [
                label(x.row),
                x.code,
                x.qty,
                money(x.row.price),
                money(x.row.cost),
              ])}
            />
            <button
              className="btn gold"
              onClick={() =>
                run(
                  {
                    type: 'operation',
                    op: 'Publish verified stock',
                    source: data.source,
                    lines: data.lines,
                    confirmed: data.confirmed,
                  },
                  'Published',
                  () => set(null),
                )
              }
            >
              Publish {data.rows.length} variants
            </button>
          </>
        )}
      </div>
    </details>
  )
}
export function FitRequest() {
  const { user, run } = useApp(),
    [photo, setPhoto] = useState(''),
    [sent, set] = useState(false)
  if (user?.role !== 'Customer')
    return !user ? (
      <a href="/login/">
        {t('Sign in')} · {t('Request fitment')}
      </a>
    ) : null
  return (
    <details>
      <summary>{t('Request fitment')}</summary>
      {sent ? (
        <p role="status">{t('Saved for review')}</p>
      ) : (
        <Form
          button={t('Request fitment')}
          submit={(a) =>
            run({ ...a, photo, type: 'operation', op: 'Request fitment' }, 'Saved', () => set(true))
          }
        >
          <Field name="note" required title={t('Vehicle and sidewall size')} />
          <PhotoField set={setPhoto} />
          <Field name="due" title={t('Callback date')} type="date" required min={dateKey()} />
          <Field name="callback" title={t('Phone and preferred time')} required />
          <label>
            <input required type="checkbox" name="consent" value="yes" />
            {t('Allow a callback · demo only')}
          </label>
        </Form>
      )}
    </details>
  )
}
export function Suggestions({ fields, set }) {
  const { db } = useApp(),
    [values, pick] = useState({})
  const rows = records(db, 'fitment').filter((x) => x.active)
  return (
    <Form
      button={t('Check fitment')}
      submit={(data) => {
        eventHit('Fitment search')
        set({ ...data })
      }}
    >
      <div className="two">
        {fields.map(([key, title, type], i) => {
          const previous = fields.slice(0, i).map((x) => x[0])
          const choices = rows.filter((x) =>
            previous.every(
              (k) =>
                !values[k] ||
                (k === 'year'
                  ? +values[k] >= x.year && +values[k] <= (x.through || x.year)
                  : String(x[k]).toLowerCase() === values[k].toLowerCase()),
            ),
          )
          const options = [
            ...new Set(
              choices.flatMap((x) =>
                key === 'year'
                  ? Array.from({ length: (x.through || x.year) - x.year + 1 }, (_, n) => x.year + n)
                  : [x[key]],
              ),
            ),
          ]
          return (
            <label key={key} className="field">
              {t(title)}
              <input
                required
                type={key === 'year' ? 'number' : 'text'}
                list={'fit-' + key}
                value={values[key] || ''}
                name={key}
                onChange={(e) => {
                  pick({ ...Object.fromEntries(previous.map((k) => [k, values[k]])), [key]: e.target.value })
                  set(null)
                }}
              />
              <datalist id={'fit-' + key}>
                {(options.length ? options : Array.isArray(type) ? type : []).map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </label>
          )
        })}
      </div>
    </Form>
  )
}
export function BranchAvailability({ p, qty }) {
  const { root, db, user, changeBranch } = useApp()
  if (!root.branches?.length || (user && user.role !== 'Customer')) return null
  return (
    <details>
      <summary>{t('Other branches')}</summary>
      {branches(root).map((b) => {
        const product = b.products.find((x) => x.id === p.id && x.active && visibleGroup(b, x) && !x.verify)
        const n = product ? Math.max(0, free(b, product, dateKey(), user?.id)) : 0
        return (
          <div className="between" key={b.branchId || 'HQ'}>
            {b.branchName || 'Colombo'} · {n} {t('Available')}
            <button
              className="btn"
              disabled={n < qty || b.branchId === db.branchId}
              onClick={() => changeBranch(b.branchId || 'HQ')}
            >
              {t('Switch branch')}
            </button>
          </div>
        )
      })}
      <small>{t('Each branch has its own basket and prices.')}</small>
    </details>
  )
}
export function Pickup() {
  return (
    <div className="two">
      <Field
        type="date"
        required
        name="pickupDay"
        min={dateKey()}
        defaultValue={addDays(dateKey(), 1)}
        title={t('Pickup date')}
      />
      <Field name="pickupTime" required title={t('Pickup time')} options={pickupTimes} />
    </div>
  )
}
export function Amendments({ order }) {
  const { db, user } = useApp()
  const rows = records(db, 'change').filter((x) => !order || (x.doc === order.id && x.party === user.id))
  return (
    <>
      <div className="stack">
        {rows.map((r) => (
          <div className="panel stack" key={r.id}>
            <strong>
              {r.doc} · {t(r.status)}
            </strong>
            <span>
              {r.note} · {r.location.address || r.location.pickupDay + ' ' + r.location.pickupTime}
            </span>
            <span>{r.lines.map((l) => l.qty + ' × ' + l.id).join(', ')}</span>
            <span>
              {money(r.before)} → {money(r.after)} · Δ {money(r.after - r.before)} · {r.response}
            </span>
            {r.status === 'Requested' && !order && (
              <Act
                op="Review order change"
                params={{ id: r.id }}
                fields={[['decision', 'Decision', ['Offered', 'Rejected']], note('Response')]}
              />
            )}
            {r.status === 'Offered' && order && (
              <Act
                op="Decide change"
                params={{ id: r.id }}
                fields={[['decision', t('Decision'), ['Accept', 'Decline']]]}
              />
            )}
          </div>
        ))}
      </div>
      {order && canChange(order) && !rows.some((r) => ['Requested', 'Offered'].includes(r.status)) && (
        <Act
          op="Request change"
          params={{ id: order.id }}
          fields={[
            ...(order.delivery === 'Pickup'
              ? [
                  when('pickupDay', t('Pickup date'), order.pickupDay || addDays(dateKey(), 1)),
                  ['pickupTime', t('Pickup time'), pickupTimes, order.pickupTime],
                ]
              : [['address', t('Delivery address'), 'text', order.address]]),
            select('line', 'Line', order.lines, (l) => l.label),
            [
              'sku',
              'Requested tyre',
              db.products.filter((x) => x.active && !x.verify).map((x) => [x.id, label(x)]),
              order.lines[0].id,
            ],
            num('qty', 'Quantity', order.lines[0].qty, 1),
            note(),
          ]}
        >
          {t('Request change')}
        </Act>
      )}
    </>
  )
}
export const funnelKeys = ['Fitment search', 'Product', 'Quote request', 'Cart', 'Checkout', 'Order']
export function eventHit(k) {
  try {
    if (localStorage.getItem('hmtp:measure') !== 'yes') return
    const id = 'hmtp:count:' + k
    localStorage.setItem(id, String(Number(localStorage.getItem(id) || 0) + 1))
  } catch {}
}
export function Preferences() {
  const [enabled, enable] = useState(false),
    [lite, light] = useState(false)
  useEffect(() => {
    enable(localStorage.getItem('hmtp:measure') === 'yes')
    light(localStorage.getItem('hmtp:lite') === 'yes')
  }, [])
  return (
    <details className="panel">
      <summary>{t('Website preferences')}</summary>
      <label>
        <input
          type="checkbox"
          checked={lite}
          onChange={(e) => {
            light(e.target.checked)
            localStorage.setItem('hmtp:lite', e.target.checked ? 'yes' : 'no')
          }}
        />{' '}
        {t('Pause homepage films on load')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            enable(e.target.checked)
            localStorage.setItem('hmtp:measure', e.target.checked ? 'yes' : 'no')
          }}
        />{' '}
        {t('Count shopping steps on this device')}
      </label>
      <button
        className="btn"
        onClick={() => funnelKeys.forEach((k) => localStorage.removeItem('hmtp:count:' + k))}
      >
        {t('Clear counts')}
      </button>
    </details>
  )
}
export function Funnel() {
  return (
    <>
      <p>Opt-in event counts on this device. Choose Website preferences in the store.</p>
      <Table
        headers="Step|Events"
        rows={funnelKeys.map((k) => [k, Number(localStorage.getItem('hmtp:count:' + k) || 0)])}
      />
    </>
  )
}
