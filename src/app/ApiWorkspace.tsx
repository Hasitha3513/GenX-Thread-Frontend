import BranchAction, { actionLabel } from './BranchAction'
import { lazy, useEffect, useState, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Menu, LogOut, Boxes } from 'lucide-react'
import Login from '@/features/auth/index'
import { Logo, Grid } from '@/commerce/context'
import { ApiError } from '@/services/api/client'
import { authenticate, type Session, type Client } from './providers/session'
import { workspaceClient } from './providers/api'
import type { Entry } from './router/policy'
import '@/commerce/erp/erp.css'
import '@/commerce/store.css'

const modules = {
  'workflow/delivery': lazy(() => import('./workflows/Delivery')),
  'workflow/payroll': lazy(() => import('./workflows/Payroll')),
  'workflow/reports': lazy(() => import('./workflows/Reports')),
  'workflow/subscription': lazy(() => import('./workflows/Subscription')),
}
const Checkout = lazy(() => import('./Checkout'))
const row = z.record(z.string(), z.unknown())
const list = z.object({
  items: z.array(row),
  more: z.boolean().optional(),
  nextOffset: z.number().nullable().optional(),
})
type Row = z.infer<typeof row>
type Page = { title: string; path: string; permission?: string; command?: 'receipt' | 'payout' }
function pages(session: Session | null) {
  const result: Page[] = []
  const add = (title: string, path: string, permission?: string, command?: Page['command']) => {
    if (!permission || session?.actions.includes(permission))
      result.push({ title, path, permission, command })
  }
  if (!session || session.user.role === 'Customer') {
    add('Store', 'storefront/products')
    if (session)
      for (const name of ['orders', 'invoices', 'balances', 'payments', 'returns', 'requests', 'quotes'])
        add('My ' + name, 'me/' + name)
    return result
  }
  const branch = 'branches/' + encodeURIComponent(session.user.branch) + '/'
  add('Stock availability', branch + 'balances', 'checkAvailability')
  for (const name of ['lots', 'units', 'movements', 'transfers', 'counts'])
    add(name, branch + name, 'stockRead')
  for (const name of ['suppliers', 'purchases', 'receipts', 'bills']) add(name, branch + name, 'purchaseRead')
  for (const name of ['orders', 'invoices', 'returns']) add(name, 'finance/' + name, 'viewSales')
  add('Receivables', 'finance/balances', 'viewPayments', 'receipt')
  add('Supplier balances', 'finance/payables', 'financeRead', 'payout')
  add('Payments', 'finance/payments', 'viewPayments')
  add('Customers', 'finance/customers', 'customerDesk')
  if (session.actions.some((a) => ['assignAgent', 'viewStops', 'agentBooks'].includes(a)))
    add('Delivery', 'workflow/delivery')
  add('Employees', 'finance/employees', 'staffRead')
  if (
    session.actions.includes('payRead') ||
    (session.workspace.linked && session.user.role === 'Employee' && session.actions.includes('ownStaff'))
  )
    add('Payroll', 'workflow/payroll')
  add('Credit', 'finance/exposures', 'financeRead')
  if (session.workspace.reports) add('Reports', 'workflow/reports')
  if (session.workspace.subscription) add('Subscription', 'workflow/subscription')
  return result
}

function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Access denied for this account.'
    if (error.status === 409) return 'Data changed. Refresh and check the current balance or sign in again.'
    if (error.status === 423) return 'Posting is paused during cutover.'
    if (error.status === 422 || error.status === 400) return 'Check the details and available balance.'
  }
  return 'Unable to confirm the request. Check the connection and retry.'
}

function Payment({
  session,
  command,
  item,
  done,
  cancel,
}: {
  session: Session
  command: 'receipt' | 'payout'
  item: Row
  done: () => void
  cancel: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [method, setMethod] = useState('Cash')
  const [pending, setPending] = useState(false)
  const key = useRef(crypto.randomUUID())
  const field = command === 'receipt' ? 'invoice' : 'purchase'
  const available = Number(item.available)
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const data = new FormData(e.currentTarget)
        setBusy(true)
        setError('')
        try {
          await session.client({
            path: 'v1/finance/' + command,
            signal: new AbortController().signal,
            branch: session.user.branch,
            method: 'POST',
            idempotencyKey: key.current,
            schema: row,
            body: {
              [field]: String(item[field]),
              amount: Number(data.get('amount')),
              expectedAvailable: available,
              method,
              ...(method === 'Cash' ? {} : { reference: String(data.get('reference')) }),
            },
          })
          done()
        } catch (err) {
          setError(message(err))
          const uncertain = !(err instanceof ApiError && err.status && err.status < 500)
          setPending(uncertain)
          if (!uncertain) key.current = crypto.randomUUID()
        } finally {
          setBusy(false)
        }
      }}
    >
      <h3>
        {command === 'receipt' ? 'Receive payment' : 'Pay supplier'} · {String(item[field])}
      </h3>
      <label className="field">
        Amount (LKR)
        <input
          name="amount"
          type="number"
          min="1"
          max={available}
          defaultValue={available}
          required
          readOnly={pending}
        />
      </label>
      <label className="field">
        Method
        <select value={method} disabled={pending} onChange={(e) => setMethod(e.target.value)}>
          {['Cash', 'Bank transfer', 'Cheque'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {method !== 'Cash' && (
        <label className="field">
          Reference
          <input name="reference" required minLength={2} readOnly={pending} />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="btn gold" disabled={busy}>
          {pending ? 'Retry payment' : 'Confirm payment'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={cancel}>
          Close
        </button>
      </div>
    </form>
  )
}

function Records({ page, session, client }: { page: Page; session: Session | null; client: Client }) {
  const [records, setRecords] = useState<z.infer<typeof list>>()
  const [error, setError] = useState('')
  const [offset, setOffset] = useState(0)
  const [refresh, reload] = useState(0)
  const [selected, select] = useState<Row>()
  const formArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) formArea.current?.scrollIntoView?.({ block: 'start' })
  }, [selected])
  const [notice, notify] = useState('')
  const [sale, setSale] = useState('')
  const history = page.path === 'finance/deliveryHistory'
  const billing = page.path.endsWith('/subscription')
  const request = page.path + (history ? '?id=' + encodeURIComponent(sale) : '')
  useEffect(() => {
    if (history && !sale) return
    const controller = new AbortController()
    setRecords(undefined)
    setError('')
    client({
      path: 'v1/' + request + (offset ? (request.includes('?') ? '&' : '?') + 'offset=' + offset : ''),
      branch: session?.user.branch,
      signal: controller.signal,
      schema: billing
        ? z
            .object({
              today: z.string(),
              mode: z.string(),
              role: z.string(),
              balances: z.array(row),
              eligibleSeats: z.number(),
              recurringMinor: z.number(),
            })
            .transform(({ balances, ...summary }) => ({ items: balances.length ? balances : [summary] }))
        : list,
    })
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data)
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof ApiError && err.status === 403 && page.path === 'me/payslips'
              ? 'Payslips require a linked employee account.'
              : message(err),
          )
      })
    return () => controller.abort()
  }, [client, offset, page.path, refresh, session, request, billing, history, sale])
  const change = (n: number) => {
    select(undefined)
    setOffset(n)
    reload((v) => v + 1)
  }
  if (history && !sale)
    return (
      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault()
          setSale(String(new FormData(event.currentTarget).get('order')).trim())
        }}
      >
        <label className="field">
          Order ID
          <input name="order" required pattern="[a-f0-9-]{36}" />
        </label>
        <button className="btn gold">View delivery history</button>
      </form>
    )
  if (error)
    return (
      <div role="alert">
        {history && (
          <button
            className="btn"
            onClick={() => {
              setError('')
              setSale('')
            }}
          >
            Change order
          </button>
        )}
        {error}{' '}
        <button className="btn" onClick={() => change(offset)}>
          Retry
        </button>
      </div>
    )
  if (!records) return <p role="status">Loading…</p>
  const { items, nextOffset } = records
  const command = page.command
  const pay =
    command &&
    session &&
    !session.readOnly &&
    session.actions.includes(command === 'receipt' ? 'receivePayment' : 'settlePayment')
  const store = page.path === 'storefront/products'
  const cols = Array.from(
    new Set(
      items.flatMap((item) =>
        Object.keys(item).filter((k) => typeof item[k] !== 'object' && k !== 'company' && k !== 'branch'),
      ),
    ),
  )
  const canOrder = store && session?.actions.includes('checkout') && !session.readOnly
  const canAct = session && items.some((item) => actionLabel(page.path, item, session))
  const actions = pay || canAct
  return (
    <>
      <div className="row between">
        <h1>{page.title}</h1>
        {history && (
          <button
            className="btn"
            onClick={() => {
              setRecords(undefined)
              setSale('')
            }}
          >
            Change order
          </button>
        )}
        <button className="btn" onClick={() => change(offset)}>
          Refresh
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      <div ref={formArea} />
      {selected && session && canAct && (
        <BranchAction
          session={session}
          item={selected}
          path={page.path}
          onClose={() => select(undefined)}
          onSaved={() => {
            notify('Saved')
            change(offset)
          }}
        />
      )}
      {selected && session && command && pay && (
        <Payment
          item={selected}
          session={session}
          command={command}
          cancel={() => select(undefined)}
          done={() => {
            notify('Payment recorded')
            change(offset)
          }}
        />
      )}
      {selected && session && canOrder && (
        <Checkout
          session={session}
          product={selected}
          cancel={() => select(undefined)}
          done={() => {
            notify('Order placed')
            change(offset)
          }}
        />
      )}
      {store && items.length ? (
        <div className="cards">
          {items.map((product) => {
            const id = String(product.id)
            const image =
              typeof product.picture === 'string' && product.picture.startsWith('/products/')
                ? product.picture
                : null
            const stock = Number(product.stock)
            const price = Number(product.price)
            return (
              <article key={id} className="product">
                <div className="product-image">
                  {image && <img src={image} loading="lazy" alt={String(product.name)} />}
                  <span className="tag">{stock > 0 ? stock + ' in stock' : 'Out of stock'}</span>
                </div>
                <div className="product-text">
                  <small>
                    {String(product.brand)} · {id}
                  </small>
                  <h3>{String(product.name)}</h3>
                  <span>{String(product.size)}</span>
                  <div className="between buy-row">
                    <b>{price > 0 ? 'LKR ' + price.toLocaleString() : 'Price on request'}</b>
                    {canOrder ? (
                      <button
                        disabled={
                          !!selected || !(price > 0 && stock > 0) || product.availability === 'unavailable'
                        }
                        className="btn gold"
                        onClick={() => {
                          notify('')
                          select(product)
                        }}
                      >
                        Order
                      </button>
                    ) : (
                      !session && (
                        <a className="btn" href="/login/">
                          Sign in to order
                        </a>
                      )
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : items.length ? (
        <Grid
          key={page.path + offset}
          cols={[...cols.map((k) => k.replaceAll('_', ' ')), ...(actions ? ['Action'] : [])]}
          rows={items}
          draw={(item: Row) => [
            ...cols.map((k) => String(item[k] ?? '—')),
            ...(actions
              ? [
                  <button
                    key="open"
                    className="btn gold sm"
                    disabled={
                      !!selected ||
                      (canAct
                        ? !session || !actionLabel(page.path, item, session)
                        : pay
                          ? Number(item.available) <= 0
                          : !Number(item.price))
                    }
                    onClick={() => {
                      notify('')
                      select(item)
                    }}
                  >
                    {canAct && session
                      ? (actionLabel(page.path, item, session) ?? '—')
                      : pay
                        ? command === 'receipt'
                          ? 'Receive payment'
                          : 'Pay supplier'
                        : 'Order'}
                  </button>,
                ]
              : []),
          ]}
        />
      ) : (
        <p>No records found.</p>
      )}
      <div className="row">
        {offset > 0 && (
          <button className="btn" onClick={() => change(Math.max(0, offset - 50))}>
            Previous
          </button>
        )}
        {nextOffset != null && (
          <button className="btn" onClick={() => change(nextOffset)}>
            Next
          </button>
        )}
        {records.more && <span>Showing the first {items.length} records.</span>}
      </div>
    </>
  )
}

export default function ApiWorkspace({ entry }: { entry: Entry }) {
  const [session, setSession] = useState<Session | null>(null)
  const [publicClient] = useState(() => workspaceClient())
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState('')
  const [mobile, toggle] = useState(false)
  const { hash } = useLocation()
  const navigate = useNavigate()
  const lifetime = useRef(new AbortController())
  useEffect(() => {
    const life = new AbortController()
    lifetime.current = life
    const lock = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', lock)
    return () => {
      life.abort()
      lifetime.current.abort()
      window.removeEventListener('pageshow', lock)
    }
  }, [])
  function reset(reason: string) {
    lifetime.current.abort()
    lifetime.current = new AbortController()
    setSession(null)
    setBusy(false)
    toggle(false)
    setAlert(reason)
    navigate('/login/', { replace: true })
  }
  useEffect(() => {
    if (!session) return
    const timer = setTimeout(
      () => reset('Session expired. Sign in again.'),
      Math.max(0, session.expires - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [session])
  async function signOut() {
    reset('')
    try {
      await session?.logout()
    } catch {
      setAlert('Signed out locally. Server revocation could not be confirmed.')
    }
  }
  if (busy) return <main role="status">Switching branch…</main>
  if (!session && entry !== 'store')
    return (
      <>
        {alert && <p role="alert">{alert}</p>}
        <Login
          authenticate={async (credentials) => {
            const signal = lifetime.current.signal
            const result = await authenticate(credentials, signal, () => {
              if (!signal.aborted) reset('Session expired. Sign in again.')
            })
            if (signal.aborted) return
            setSession(result)
            setAlert('')
            navigate(result.user.role === 'Customer' ? '/account/' : '/erp/', { replace: true })
          }}
        />
      </>
    )
  const links = pages(session)
  const page = links.find((p) => '#' + p.path === hash) ?? links[0]
  const Module = page && Object.hasOwn(modules, page.path) ? modules[page.path as keyof typeof modules] : null
  const body =
    Module && session ? (
      <Module key={session.user.branch + page?.path} session={session} />
    ) : page ? (
      <Records
        key={[session?.user.id, session?.user.branch, page.path].join(':')}
        session={session}
        client={session?.client ?? publicClient}
        page={page}
      />
    ) : (
      <p>No modules are available for this account.</p>
    )
  if (!session)
    return (
      <div className="store">
        <header className="shop-width between">
          <Logo />
          <a className="btn gold" href="/login/">
            Sign in
          </a>
        </header>
        <main className="shop-width section">{body}</main>
      </div>
    )
  return (
    <div className={'erp ' + (mobile ? 'mobile-open' : '')}>
      {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => toggle(false)} />}
      <aside className="rail noprint">
        <div className="brand between">
          <Logo />
          <b>{session.user.company}</b>
        </div>
        <nav>
          <div>
            <small>{session.user.role}</small>
            {links.map((link) => (
              <a
                key={link.path}
                href={'#' + link.path}
                className={link === page ? 'active' : ''}
                onClick={() => toggle(false)}
              >
                <Boxes />
                {link.title}
              </a>
            ))}
          </div>
        </nav>
      </aside>
      <div className="workspace">
        <header className="erp-top between noprint">
          <button className="icon mobile" aria-label="Navigation" onClick={() => toggle(!mobile)}>
            <Menu />
          </button>
          <label className="field">
            Branch
            <select
              value={session.user.branch}
              onChange={async (e) => {
                const id = e.target.value
                setBusy(true)
                try {
                  const next = await session.switchBranch(id)
                  setSession({ ...session, ...next })
                  navigate(location.pathname, { replace: true })
                } catch {
                  reset('Could not confirm branch. Sign in again.')
                  await session.logout().catch(() => undefined)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {session.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            {session.user.name}
            <button className="icon" aria-label="Sign out" onClick={signOut}>
              <LogOut />
            </button>
          </div>
        </header>
        <main id="workspace-content">
          {session.workspace.frozen && <p role="status">Posting is paused during cutover.</p>}
          {body}
        </main>
      </div>
    </div>
  )
}
