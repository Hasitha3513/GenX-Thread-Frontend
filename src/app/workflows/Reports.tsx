import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { ApiError } from '@/services/api/client'
import { branch, display, explain, text, today, useView, type Props } from './common'

const preview = z.object({
  fields: z.array(z.string()),
  columns: z.array(z.string()),
  items: z.array(z.record(z.string(), z.unknown())),
  totals: z.record(z.string(), z.number()),
  ids: z.array(z.union([z.string(), z.number()])).transform((ids) => ids.map(String)),
  count: z.number(),
  nextOffset: z.number().nullable(),
  snapshot: z.string().regex(/^[0-9a-f]{64}$/),
  snapshotAt: z.string(),
  sort: z.string(),
  direction: z.enum(['asc', 'desc']),
})
// Both paging and CSV must reference the exact filters reviewed by the user.
export function reportQuery(filters: string, snapshot: string, offset?: number) {
  const params = new URLSearchParams(filters)
  params.set('snapshot', snapshot)
  params.delete('limit')
  params.delete('offset')
  if (offset !== undefined) {
    params.set('limit', '25')
    params.set('offset', String(offset))
  }
  return params.toString()
}
function Report({ session, type, snapshot }: Props & { type: string; snapshot: boolean }) {
  const [query, apply] = useState(type === 'statement' ? '' : 'type=' + type)
  const [offset, page] = useState(0)
  const [stamp, setStamp] = useState('')
  const [selection, setSelection] = useState<string[]>([])
  const [error, showError] = useState('')
  const [busy, setBusy] = useState(false)
  const lifetime = useRef<AbortController | null>(null)
  const path = branch(session) + 'reports'
  const { status, data, refresh } = useView(
    session,
    query ? path + '?' + (stamp ? reportQuery(query, stamp, offset) : query) : '',
    preview,
  )
  useEffect(() => () => lifetime.current?.abort(), [])
  function reset(next: string) {
    lifetime.current?.abort()
    setBusy(false)
    showError('')
    page(0)
    setStamp('')
    apply(next)
    setSelection([])
    refresh()
  }
  async function download() {
    if (!data || busy) return
    const ctrl = new AbortController()
    lifetime.current = ctrl
    setBusy(true)
    showError('')
    try {
      const file = await session.client({
        path: path + '.csv?' + reportQuery(query, data.snapshot),
        csv: true,
        branch: session.user.branch,
        signal: ctrl.signal,
        schema: z.string().min(1),
      })
      if (ctrl.signal.aborted) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([file], { type: 'text/csv;charset=utf-8' }))
      link.download = type + '-' + session.user.branch + '.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (e) {
      if (!ctrl.signal.aborted)
        showError(
          e instanceof ApiError && e.status === 409
            ? 'The snapshot changed. Refresh and review before exporting.'
            : explain(e),
        )
    } finally {
      if (!ctrl.signal.aborted) setBusy(false)
    }
  }
  const params = new URLSearchParams(query)
  function edit(key: string, value: string) {
    if (value) params.set(key, value)
    else params.delete(key)
    reset(params.toString())
  }
  const selected = params.has('id')
  return (
    <section className="stack">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const filters = new URLSearchParams({ type })
          for (const field of ['from', 'to', 'party', 'status', 'q', 'threshold'])
            if (text(form, field)) filters.set(field, text(form, field))
          reset(filters.toString())
        }}
      >
        <div className="row wrap">
          {!snapshot && (
            <>
              {['from', 'to'].map((key) => (
                <label key={key} className="field">
                  {key === 'from' ? 'From' : 'To'}
                  <input type="date" name={key} max={today(session)} />
                </label>
              ))}
            </>
          )}
          {type === 'statement' && (
            <label className="field">
              Customer ID
              <input required name="party" pattern="[0-9a-f-]{36}" />
            </label>
          )}
          {type === 'reorder' && (
            <label className="field">
              Stock threshold
              <input type="number" min="0" max="999999" name="threshold" />
            </label>
          )}
          <label className="field">
            Search
            <input type="search" name="q" maxLength={100} />
          </label>
          {data?.fields.includes('status') && (
            <label className="field">
              Status
              <input name="status" maxLength={40} defaultValue={params.get('status') ?? ''} />
            </label>
          )}
          <button className="btn gold">Apply filters</button>
        </div>
      </form>
      {status}
      {query && (
        <button className="btn" onClick={() => reset(query)}>
          Refresh preview
        </button>
      )}
      {data && (
        <>
          <div className="row wrap">
            <strong>{data.count} matching rows</strong> · {new Date(data.snapshotAt).toLocaleString()}
            <label className="field">
              Sort
              <select value={data.sort} onChange={(e) => edit('sort', e.target.value)}>
                {data.fields.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <button
              className="btn"
              onClick={() => edit('direction', data.direction === 'asc' ? 'desc' : 'asc')}
            >
              {data.direction === 'asc' ? 'Ascending' : 'Descending'}
            </button>
          </div>
          <details className="panel">
            <summary>Visible and exported columns</summary>
            {data.fields.map((field) => (
              <label key={field} className="row">
                <input
                  type="checkbox"
                  checked={data.columns.includes(field)}
                  disabled={data.columns.length === 1 && data.columns.includes(field)}
                  onChange={(e) =>
                    edit(
                      'columns',
                      data.fields
                        .filter((k) => (k === field ? e.target.checked : data.columns.includes(k)))
                        .join(','),
                    )
                  }
                />
                {field}
              </label>
            ))}
          </details>
          <div className="panel" style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Select</th>
                  {data.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((item, i) => {
                  const id = data.ids[i]
                  return (
                    <tr key={id ?? i}>
                      <td>
                        {id && (
                          <input
                            type="checkbox"
                            aria-label={'Select ' + id}
                            disabled={selected || (!selection.includes(id) && selection.length >= 100)}
                            checked={selected || selection.includes(id)}
                            onChange={(e) =>
                              setSelection(
                                e.target.checked ? [...selection, id] : selection.filter((x) => x !== id),
                              )
                            }
                          />
                        )}
                      </td>
                      {data.columns.map((col) => (
                        <td key={col}>{display(item[col])}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th>Totals</th>
                  {data.columns.map((c) => (
                    <td key={c}>{data.totals[c] ?? ''}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          {!data.count && <p>No matching records.</p>}
          <div className="row wrap">
            <button
              className="btn"
              disabled={busy || !offset}
              onClick={() => {
                setStamp(data.snapshot)
                page(Math.max(0, offset - 25))
              }}
            >
              Previous
            </button>
            <span>
              {data.count ? offset + 1 : 0}–{offset + data.items.length} of {data.count}
            </span>
            <button
              className="btn"
              disabled={busy || data.nextOffset === null}
              onClick={() => {
                setStamp(data.snapshot)
                page(data.nextOffset ?? 0)
              }}
            >
              Next
            </button>
            {selected ? (
              <button className="btn" onClick={() => edit('id', '')}>
                Show all
              </button>
            ) : (
              selection.length > 0 && (
                <button
                  className="btn"
                  onClick={() => {
                    selection.forEach((id) => params.append('id', id))
                    reset(params.toString())
                  }}
                >
                  Preview selected ({selection.length})
                </button>
              )
            )}
            {session.actions.includes('exportReports') && (
              <button
                className="btn gold"
                disabled={busy || (!selected && selection.length > 0)}
                onClick={download}
              >
                {busy ? 'Exporting…' : 'Export CSV · ' + data.count + ' rows'}
              </button>
            )}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
export default function Reports({ session }: Props) {
  const options = session.workflows?.reports ?? []
  const [type, choose] = useState(options[0]?.type ?? '')
  const report = options.find((x) => x.type === type)
  return (
    <div className="stack">
      <h1>Reports</h1>
      <label className="field">
        Report
        <select value={type} onChange={(e) => choose(e.target.value)}>
          {options.map((x) => (
            <option key={x.type} value={x.type}>
              {x.type.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </label>
      {report ? (
        <Report session={session} key={type} {...report} />
      ) : (
        <p>No reports available for this branch.</p>
      )}
    </div>
  )
}
