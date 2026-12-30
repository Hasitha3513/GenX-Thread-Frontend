import React from 'react'

import { useApp, Field, Form, Print, Grid, Badge } from '../context'
import { Page } from '../../components/common/Page'
import { money, dateKey, label } from '../domain.js'
import { records } from './core'
import './suite.css'
export { useApp, Field, Form, Print, Grid, Badge, money, dateKey, records, label }
export const choices = (rows) => rows.map((x) => [x.id, x.name || x.id])
export const num = (key, title, val, min = 0, max = 1e10, step = 1) => [
  key,
  title,
  'number',
  val,
  { min, max, step },
]
export const when = (key, title, val = dateKey(), props) => [key, title, 'date', val, props]
export const note = (title = 'Reason') => ['note', title, 'textarea']
export const select = (key, title, rows, fmt = (x) => x.name || x.id) => [
  key,
  title,
  rows.map((r) => [r.id, fmt(r)]),
]
export function Inputs({ fields }) {
  return fields.map(([name, title, kind, value, props = { optional: false }]) => {
    const { optional, ...attr } = props || {}
    const args = { required: !optional, name, defaultValue: value, ...attr }
    return kind === 'textarea' ? (
      <Field title={title} key={name}>
        <textarea rows="3" {...args} />
      </Field>
    ) : (
      <Field
        key={name}
        title={title}
        {...args}
        {...(Array.isArray(kind) ? { options: kind } : { type: kind || 'text' })}
      />
    )
  })
}
export function Act({
  op,
  params = {},
  fields = [],
  children,
  primary,
  info,
  success,
  after,
  disabled,
  title,
  wide = false,
}) {
  const { show, run, user } = useApp()
  const denied = user?.readOnly || user?.denied?.includes('op:' + op)
  return (
    <button
      type="button"
      title={denied ? 'Restricted by your account permissions' : undefined}
      disabled={disabled || denied}
      className={'btn noprint ' + (primary ? 'gold' : '')}
      onClick={() =>
        show(
          title || op,
          <Form
            button={op === 'Accept quotation' ? title || op : op}
            submit={(data) =>
              run({ ...data, ...params, type: 'operation', op }, success || op + ' · Saved', after)
            }
          >
            {info}
            <Inputs fields={fields} />
            {!fields.length && !info && (
              <p>
                Confirm {op.toLowerCase()} {params.id || ''}?
              </p>
            )}
          </Form>,
          wide,
        )
      }
    >
      {children || (op === 'Accept quotation' && title) || op}
    </button>
  )
}
export function Desk({ title, note, actions, children, tabs, active, onTab }) {
  return (
    <Page
      title={title}
      note={note}
      actions={
        <>
          {actions}
          <Print />
        </>
      }
    >
      <div className="stack suite">
        {tabs && (
          <div className="op-tabs noprint">
            {tabs.map((x) => (
              <button key={x} aria-pressed={x === active} onClick={() => onTab(x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        {children}
      </div>
    </Page>
  )
}
export function Metrics({ items }) {
  return (
    <div className="op-metrics">
      {items.map(([k, v, n]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
          {n && <small>{n}</small>}
        </div>
      ))}
    </div>
  )
}
export function Table({ headers, rows, actions, name = 'HMTP-report', compact = false }) {
  const cols = typeof headers === 'string' ? headers.split('|') : headers
  return (
    <Grid
      key={cols.join()}
      compact={compact}
      filename={name}
      cols={actions ? [...cols, 'Actions'] : cols}
      rows={rows}
      csv={(r) => (actions ? [...r, ''] : r)}
      draw={(r) => (actions ? [...r, <div className="row wrap noprint">{actions(r)}</div>] : r)}
    />
  )
}
export function BarList({ data, fmt = money }) {
  const max = Math.max(1, ...data.map((r) => Math.abs(r[1])))
  return (
    <div className="stack panel">
      {data.map(([key, n]) => (
        <div key={key}>
          <div className="between">
            <b>{key}</b>
            <strong>{fmt(n)}</strong>
          </div>
          <div className="op-track">
            <i
              style={{ width: (100 * Math.abs(n)) / max + '%', background: n < 0 ? '#c8443c' : undefined }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
export function Picker({ title, rows, value, set, format = (x) => x.name || x.id, all }) {
  return (
    <Field
      title={title}
      value={value || ''}
      onChange={(e) => set(e.target.value)}
      options={[...(all ? [['', all]] : []), ...rows.map((x) => [x.id, format(x)])]}
    />
  )
}
export function Button({ children, onClick, disabled, primary = false }) {
  return (
    <button
      className={'btn noprint ' + (primary ? 'gold' : '')}
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
