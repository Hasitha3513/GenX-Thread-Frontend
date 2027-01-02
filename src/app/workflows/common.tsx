import { useEffect, useRef, useState, type ReactNode } from 'react'
import { z } from 'zod'
import { ApiError } from '@/services/api/client'
import type { Session } from '../providers/session'
import { Grid } from '@/commerce/context'

export type Props = { session: Session }
export const record = z.record(z.string(), z.unknown())
export const rows = z.array(record)
export const list = z.object({ items: rows, more: z.boolean().optional() })
export type Row = z.infer<typeof record>
export const finance = 'v1/finance/'
export const branch = (s: Session) => 'v1/branches/' + encodeURIComponent(s.user.branch) + '/'
export const allowed = (s: Session, permission: string) => !s.readOnly && s.actions.includes(permission)
export function explain(err: unknown) {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 403:
        return 'Access denied. Check the branch, permissions and independent approval rules.'
      case 402:
        return 'A subscription update is required to use this feature.'
      case 404:
        return 'Record unavailable in this branch.'
      case 409:
        return 'The record or approval changed. Refresh and verify the latest figures before continuing.'
      case 400:
      case 422:
        return 'Check the fields, dates and amounts. The server declined this request.'
      case 423:
        return 'Posting is paused during cutover.'
    }
  }
  return 'The request could not be confirmed. Check the connection.'
}
export function useView<T>(session: Session, path: string, schema: z.ZodType<T>) {
  const [result, setResult] = useState<{ path: string; value?: T; error?: string }>()
  const [revision, reload] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const signal = controller.signal
    session
      .client({ path, branch: session.user.branch, signal, schema })
      .then((value) => {
        if (!signal.aborted) setResult({ path, value })
      })
      .catch((err) => {
        if (!signal.aborted) setResult({ path, error: explain(err) })
      })
    return () => controller.abort()
  }, [session, path, schema, revision])
  const current = result?.path === path ? result : undefined
  function refresh() {
    setResult(undefined)
    reload((n) => n + 1)
  }
  return {
    data: current?.value,
    refresh,
    status: !path ? null : current?.error ? (
      <p role="alert">
        {current.error}{' '}
        <button type="button" className="btn" onClick={refresh}>
          Retry
        </button>
      </p>
    ) : !current ? (
      <p role="status">Loading…</p>
    ) : null,
  }
}
type JSONBody = Record<string, z.infer<ReturnType<typeof z.json>>>
const result = z.object({}).passthrough()
type SubmitProps = Props & {
  title: string
  path: string
  body: (data: FormData) => JSONBody
  done: () => void
  children?: ReactNode
  disabled?: boolean
}
export function Submit({ session, path, title, body, children, done, disabled }: SubmitProps) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const pending = useRef<{ payload: JSONBody; key: string; path: string } | undefined>(undefined)
  const lock = useRef(false)
  const life = useRef<AbortController | null>(null)
  useEffect(() => () => life.current?.abort(), [])
  if (session.readOnly) return null
  return (
    <form
      className="panel stack"
      onSubmit={async (event) => {
        event.preventDefault()
        if (lock.current || disabled) return
        if (!pending.current) {
          const payload = body(new FormData(event.currentTarget))
          if (!window.confirm(title + ' · ' + session.user.branch + '?')) return
          pending.current = { payload, path, key: crypto.randomUUID() }
        }
        const command = pending.current
        lock.current = true
        setBusy(true)
        setError('')
        const controller = new AbortController()
        life.current = controller
        try {
          await session.client({
            path: command.path,
            method: 'POST',
            branch: session.user.branch,
            signal: controller.signal,
            idempotencyKey: command.key,
            body: command.payload,
            schema: result,
          })
          if (!controller.signal.aborted) {
            pending.current = undefined
            setUncertain(false)
            done()
          }
        } catch (err) {
          if (controller.signal.aborted) return
          const unknown = !(err instanceof ApiError && err.status && err.status < 500)
          if (!unknown) pending.current = undefined
          setUncertain(unknown)
          setError(
            unknown
              ? 'Outcome unknown. Retry this exact request or check the record before starting another.'
              : explain(err),
          )
        } finally {
          lock.current = false
          if (!controller.signal.aborted) setBusy(false)
        }
      }}
    >
      <fieldset disabled={busy || uncertain} className="stack">
        <legend>{title}</legend>
        {children}
      </fieldset>
      {error && <span role="alert">{error}</span>}
      <button className="btn gold" disabled={busy || disabled}>
        {busy ? 'Saving…' : uncertain ? 'Retry same request' : title}
      </button>
    </form>
  )
}
export function display(value: unknown): string {
  if (value == null) return '—'
  if (Array.isArray(value)) return value.map(display).join(', ')
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([name, v]) => name + ': ' + display(v))
      .join(' · ')
  return String(value)
}
export function List({
  items,
  columns,
  action,
  more,
}: {
  items: Row[]
  columns?: string[]
  action?: (item: Row) => ReactNode
  more?: boolean
}) {
  if (!items.length) return <p>No records found.</p>
  const keys = columns ?? Array.from(new Set(items.flatMap((item) => Object.keys(item))))
  return (
    <>
      <Grid
        cols={[...keys, ...(action ? ['Action'] : [])]}
        rows={items}
        draw={(item: Row) => [...keys.map((k) => display(item[k])), ...(action ? [action(item)] : [])]}
      />
      {more && (
        <p role="status">
          Showing the first {items.length} results. Narrow the filter for additional records.
        </p>
      )}
    </>
  )
}
export function Facts({ data }: { data: Row }) {
  return (
    <dl className="panel">
      {Object.entries(data).map(([label, value]) => (
        <div className="row between" key={label}>
          <dt>{label}</dt>
          <dd>{display(value)}</dd>
        </div>
      ))}
    </dl>
  )
}
export function NumberField({
  name,
  label,
  min = 0,
  max = 1000000000000,
  step = 1,
  value,
}: {
  name: string
  label: string
  min?: number
  step?: number
  max?: number
  value?: number
}) {
  return (
    <label className="field">
      {label}
      <input type="number" name={name} min={min} max={max} step={step} required defaultValue={value} />
    </label>
  )
}
export const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
export const amount = (form: FormData, key: string) => Number(form.get(key))
export function Note() {
  return (
    <label className="field">
      Note
      <input name="note" required maxLength={250} />
    </label>
  )
}
export function Month({ value, change }: { value: string; change: (v: string) => void }) {
  return (
    <label className="field">
      Period
      <input
        type="month"
        value={value}
        onChange={(e) => {
          if (e.target.value) change(e.target.value)
        }}
      />
    </label>
  )
}
export function today(s: Session) {
  return s.workflows?.day ?? new Date().toISOString().slice(0, 10)
}
export function Reload({ refresh }: { refresh: () => void }) {
  return (
    <button type="button" className="btn" onClick={refresh}>
      Refresh
    </button>
  )
}
