import { useState, useRef } from 'react'
import { z } from 'zod'
import { ApiError } from '@/services/api/client'
import type { Session } from './providers/session'

type RecordRow = Record<string, unknown>
type Props = { session: Session; path: string; item: RecordRow; onSaved: () => void; onClose: () => void }

export function actionLabel(path: string, item: RecordRow, session: Session) {
  if (session.readOnly) return
  const allows = (action: string) => session.actions.includes(action)
  if (path === 'finance/invoices' && allows('requestReturn') && item.invoice) return 'Request return'
  if (path === 'finance/orders') {
    if (item.status === 'placed' && allows('quotePrice')) return 'Mark ready'
    if (item.status === 'ready' && allows('issueInvoice')) return 'Issue invoice'
  }
  if (path.endsWith('/suppliers') && allows('Purchase') && item.active) return 'New purchase'
  if (path.endsWith('/purchases') && allows('Purchase') && item.status === 'Draft') return 'Submit purchase'
  if (path.endsWith('/balances') && path.startsWith('branches/') && allows('stock')) return 'Move stock'
}

export default function BranchAction({ session, path, item, onSaved, onClose }: Props) {
  const [place, setPlace] = useState('shop')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const key = useRef(crypto.randomUUID())
  const label = actionLabel(path, item, session)
  const base = 'branches/' + encodeURIComponent(session.user.branch) + '/'
  if (!label) return null
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const data = new FormData(e.currentTarget)
        const qty = Number(data.get('qty'))
        const id = String(item.id)
        const version = Number(item.version)
        const price = Number(data.get('price'))
        const sku = String(data.get('sku'))
        const reason = String(data.get('reason'))
        function command(): {
          target: string
          body: Record<string, string | number | { sku: string; price: number; qty: number }[]>
        } {
          switch (label) {
            case 'Request return':
              return {
                target: base + 'invoices/' + String(item.invoice) + '/returns',
                body: { sku, version, qty, reason },
              }
            case 'New purchase':
              return { target: base + 'purchases', body: { supplier: id, lines: [{ sku, price, qty }] } }
            case 'Submit purchase':
              return { target: base + 'purchases/' + id + '/order', body: { version } }
            case 'Move stock':
              return {
                target: base + 'move',
                body: { sku: String(item.sku), qty, place, reason },
              }
            case 'Issue invoice':
              return { target: 'finance/invoice', body: { id, version, expectedTotal: Number(item.total) } }
            default:
              return { target: 'finance/ready', body: { id, version } }
          }
        }
        setBusy(true)
        try {
          const { target, body } = command()
          await session.client({
            path: 'v1/' + target,
            method: 'POST',
            branch: session.user.branch,
            body,
            signal: new AbortController().signal,
            idempotencyKey: key.current,
            schema: z.record(z.string(), z.unknown()),
          })
          onSaved()
        } catch (err) {
          const uncertain = !(err instanceof ApiError && err.status && err.status < 500)
          setPending(uncertain)
          if (!uncertain) key.current = crypto.randomUUID()
          setError(
            uncertain
              ? 'Result unknown. Retry with the same details or verify the record.'
              : 'Request declined. Check permissions, details and current version.',
          )
        } finally {
          setBusy(false)
        }
      }}
    >
      <h3>
        {label} · {String(item.name ?? item.sku ?? item.id)}
      </h3>
      {label === 'Request return' && (
        <>
          <label className="field">
            Invoice SKU
            <input required name="sku" readOnly={pending || busy} />
          </label>
          <label className="field">
            Reason
            <input required maxLength={250} name="reason" readOnly={pending || busy} />
          </label>
        </>
      )}
      {label === 'New purchase' && (
        <>
          <label className="field">
            SKU
            <input required name="sku" readOnly={pending || busy} />
          </label>
          <label className="field">
            Unit price (LKR)
            <input required name="price" type="number" min="1" readOnly={pending || busy} />
          </label>
        </>
      )}
      {label === 'Move stock' && (
        <>
          <label className="field">
            From
            <select
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              name="place"
              disabled={busy || pending}
            >
              <option value="depot">Depot to shop</option>
              <option value="shop">Shop to depot</option>
            </select>
          </label>
          <label className="field">
            Reason
            <input required name="reason" readOnly={pending || busy} />
          </label>
        </>
      )}
      {(label === 'Request return' || label === 'New purchase' || label === 'Move stock') && (
        <label className="field">
          Quantity
          <input required name="qty" type="number" min="1" readOnly={pending || busy} />
        </label>
      )}
      {item.total != null && <strong>LKR {Number(item.total).toLocaleString()}</strong>}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="btn gold" disabled={busy}>
          {pending ? 'Retry' : 'Confirm'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  )
}
