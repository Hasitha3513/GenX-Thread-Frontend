import { useState, useRef, useEffect } from 'react'
import { z } from 'zod'
import { ApiError } from '@/services/api/client'
import type { Session } from './providers/session'

const quote = z.object({
  grand: z.number().int().nonnegative(),
  lines: z.array(z.object({ sku: z.string(), qty: z.number(), price: z.number() })).length(1),
})
type Props = { product: Record<string, unknown>; session: Session; done: () => void; cancel: () => void }
export default function Checkout({ product, session, done, cancel }: Props) {
  const [qty, setQty] = useState(1)
  const [delivery, setDelivery] = useState('Pickup')
  const [total, setTotal] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const key = useRef(crypto.randomUUID())
  const id = String(product.id)
  const { client, user } = session
  useEffect(() => {
    const controller = new AbortController()
    setTotal(undefined)
    setError('')
    if (!Number.isInteger(qty) || qty < 1) return
    const timer = setTimeout(async () => {
      try {
        const preview = await client({
          path: 'v1/finance/preview',
          method: 'POST',
          signal: controller.signal,
          branch: user.branch,
          body: { lines: [{ id, qty }] },
          schema: quote,
        })
        if (controller.signal.aborted) return
        const line = preview.lines[0]
        if (!line || line.sku !== id || line.qty !== qty || line.price !== Number(product.price))
          throw Error()
        setTotal(preview.grand)
      } catch {
        if (!controller.signal.aborted)
          setError('Price or availability could not be confirmed. Refresh the catalogue.')
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [qty, id, user.branch, client, product.price])
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy || total === undefined) return
        const data = new FormData(e.currentTarget)
        setBusy(true)
        try {
          await client({
            path: 'v1/finance/checkout',
            method: 'POST',
            signal: new AbortController().signal,
            branch: user.branch,
            idempotencyKey: key.current,
            schema: z.object({ id: z.string() }),
            body: {
              name: String(data.get('name')),
              phone: String(data.get('phone')),
              delivery,
              method: delivery === 'Pickup' ? 'Pay on pickup' : 'Pay on delivery',
              ...(delivery === 'Delivery' ? { address: String(data.get('address')) } : {}),
              lines: [{ id, qty, price: Number(product.price) }],
              expectedTotal: total,
            },
          })
          done()
        } catch (err) {
          if (err instanceof ApiError && err.status && err.status < 500) {
            setError('Order declined. Check your contact details or refresh stock and price.')
            setUncertain(false)
            key.current = crypto.randomUUID()
          } else {
            setUncertain(true)
            setError(
              'Order status unknown. Retry with the same details or check My orders before ordering again.',
            )
          }
        } finally {
          setBusy(false)
        }
      }}
    >
      <h3>{String(product.name)}</h3>
      <label className="field">
        Quantity
        <input
          type="number"
          required
          min={1}
          max={Math.min(999, Number(product.stock))}
          readOnly={uncertain || busy}
          value={qty || ''}
          onChange={(e) => {
            setTotal(undefined)
            setQty(Number(e.target.value))
          }}
        />
      </label>
      <label className="field">
        Name
        <input name="name" required defaultValue={user.name} readOnly={uncertain || busy} />
      </label>
      <label className="field">
        Phone
        <input type="tel" name="phone" required readOnly={uncertain || busy} />
      </label>
      <label className="field">
        Delivery
        <select disabled={uncertain || busy} value={delivery} onChange={(e) => setDelivery(e.target.value)}>
          <option>Pickup</option>
          <option>Delivery</option>
        </select>
      </label>
      {delivery === 'Delivery' && (
        <label className="field">
          Address
          <input required name="address" readOnly={uncertain || busy} />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {total !== undefined && (
        <strong>
          Pay on {delivery.toLowerCase()} · LKR {total.toLocaleString()}
        </strong>
      )}
      <div className="row">
        <button className="btn gold" disabled={total === undefined || busy}>
          {uncertain ? 'Retry order' : 'Place order'}
        </button>
        <button className="btn" type="button" onClick={cancel} disabled={busy}>
          Close
        </button>
      </div>
    </form>
  )
}
