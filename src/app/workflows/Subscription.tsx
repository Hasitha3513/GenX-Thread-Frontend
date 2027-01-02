import './print.css'
import { useState } from 'react'
import { z } from 'zod'
import { Facts, List, record, rows, Reload, Submit, text, useView, type Props } from './common'

const path = 'v1/company/subscription'
const payment = z.object({ ref: z.string(), amount: z.number(), day: z.string(), state: z.string() })
const bill = z.object({
  id: z.string(),
  period: z.string(),
  totalMinor: z.number(),
  due: z.string(),
  payments: z.array(payment),
})
const contract = z.object({
  role: z.enum(['owner', 'payer']),
  today: z.iso.date(),
  mode: z.string(),
  recurringMinor: z.number(),
  eligibleSeats: z.number(),
  book: z.object({
    revision: z.number(),
    group: z.string(),
    currency: z.string(),
    plan: z.string(),
    events: rows,
    bills: z.array(bill),
    assignments: rows,
    payer: z.object({ expires: z.string(), limit: z.number() }).nullable(),
  }),
  estimate: record,
  rates: record,
  entitlements: z.object({ seats: z.number(), reports: z.boolean() }),
  balances: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      exposureMinor: z.number(),
      availableMinor: z.number(),
      outstandingMinor: z.number(),
    }),
  ),
})
type BookView = z.infer<typeof contract>
const money = (minor: number) =>
  'LKR ' + (minor / 100).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function minor(input: FormData, key: string) {
  const value = Number(text(input, key))
  return Number.isSafeInteger(Math.round(value * 100)) ? Math.round(value * 100) : 0
}
function Currency({ name, label, max }: { name: string; label: string; max?: number }) {
  return (
    <label className="field">
      {label} (LKR)
      <input
        type="number"
        name={name}
        min="0.01"
        step="0.01"
        max={max === undefined ? Number.MAX_SAFE_INTEGER / 100 : max / 100}
        required
      />
    </label>
  )
}
function PaymentPanel({
  session,
  data,
  bill,
  refresh,
}: Props & { data: BookView; bill: BookView['book']['bills'][number]; refresh: () => void }) {
  const { book, today, mode } = data
  const balance = data.balances.find((entry) => entry.id === bill.id)
  const demo = mode === 'sandbox'
  if (!balance) return <p>Balance unavailable. Refresh the subscription.</p>
  const limit = Math.min(
    balance.availableMinor,
    book.payer && book.payer.expires > today ? book.payer.limit : 0,
  )
  const id = bill.id
  const context = { revision: book.revision, day: today }
  return (
    <>
      <p>
        {balance.status} · Outstanding {money(balance.outstandingMinor)} · Pending{' '}
        {money(balance.exposureMinor)}
      </p>
      <List items={bill.payments.map(({ amount, ...entry }) => ({ ...entry, amount: money(amount) }))} />
      {data.role === 'payer' && (
        <>
          {demo &&
            bill.payments
              .filter((p) => p.state === 'UNKNOWN')
              .map((p) => (
                <Submit
                  key={p.ref}
                  session={session}
                  title={'Resolve simulated payment ' + p.ref}
                  path={path + '/change'}
                  done={refresh}
                  body={(f) => ({
                    ...context,
                    command: { type: 'resolve', id, ref: p.ref, success: text(f, 'result') === 'Confirmed' },
                  })}
                >
                  <label className="field">
                    Simulation outcome
                    <select name="result" required defaultValue="">
                      <option disabled value="">
                        Choose outcome
                      </option>
                      <option>Confirmed</option>
                      <option>Failed</option>
                    </select>
                  </label>
                </Submit>
              ))}
          {limit > 0 && !balance.exposureMinor && (
            <Submit
              session={session}
              path={path + '/change'}
              title={demo ? 'Simulate payment' : 'Record payment for verification'}
              done={refresh}
              body={(form) => ({
                ...context,
                command: {
                  type: 'pay',
                  id,
                  ref: text(form, 'ref'),
                  amount: minor(form, 'amount'),
                  timeout: !demo || text(form, 'outcome') === 'Pending',
                },
              })}
            >
              <p>
                Invoice {id} · Maximum {money(limit)}
              </p>
              <Currency label="Payment amount" name="amount" max={limit} />
              <label className="field">
                Unique payment reference
                <input name="ref" maxLength={80} required />
              </label>
              {demo ? (
                <label className="field">
                  Sandbox result
                  <select name="outcome">
                    <option>Pending</option>
                    <option>Confirmed</option>
                  </select>
                </label>
              ) : (
                <p>The payment stays pending until independently verified.</p>
              )}
            </Submit>
          )}
        </>
      )}
    </>
  )
}
function Invoice({
  session,
  bill,
  data,
  refresh,
}: Props & { bill: BookView['book']['bills'][number]; data: BookView; refresh: () => void }) {
  const invoice = useView(session, 'v1/company/invoices/' + encodeURIComponent(bill.id), record)
  return (
    <section className="panel stack print-bill">
      {invoice.status}
      {invoice.data && (
        <>
          <div className="invoice-copy">
            <h2>Invoice {bill.id}</h2>
            <Facts data={invoice.data} />
          </div>
          <button className="btn noprint" onClick={() => window.print()}>
            Print invoice
          </button>
          <PaymentPanel session={session} data={data} bill={bill} refresh={refresh} />
        </>
      )}
    </section>
  )
}
function Plan({ session, data, refresh }: Props & { data: BookView; refresh: () => void }) {
  const { today, book, entitlements, eligibleSeats } = data
  const context = { day: today, revision: book.revision }
  const save = { session, path: path + '/change', done: refresh }
  // Expired appointments remain in the ledger. They may be renewed immediately.
  const active = book.payer && book.payer.expires > today ? book.payer : null
  if (data.role === 'owner')
    return (
      <Submit
        {...save}
        title={active ? 'Revoke payer access' : 'Authorize billing account'}
        body={(form) => {
          const command: Record<string, string | number | boolean> = { type: 'payer', enabled: !active }
          if (!active) {
            command.limit = minor(form, 'limit')
            command.expires = text(form, 'expires')
          }
          return { ...context, command }
        }}
      >
        {active ? (
          <p>
            Limit {money(active.limit)} · Expires {active.expires}
          </p>
        ) : (
          <>
            <Currency name="limit" label="Maximum payment" />
            <label className="field">
              Expiry (exclusive)
              <input type="date" name="expires" min={today} required />
            </label>
          </>
        )}
      </Submit>
    )
  return (
    <>
      {eligibleSeats !== entitlements.seats && (
        <Submit
          {...save}
          title={'Update billed seats to ' + eligibleSeats}
          disabled={eligibleSeats < 5 || eligibleSeats > 10000}
          body={() => ({ ...context, command: { type: 'seats', count: eligibleSeats } })}
        >
          <p>
            Current seats {entitlements.seats} · Eligible seats {eligibleSeats}
          </p>
        </Submit>
      )}
      <Submit
        {...save}
        title={entitlements.reports ? 'Remove reports add-on' : 'Enable reports add-on'}
        body={() => ({ ...context, command: { type: 'addon', enabled: !entitlements.reports } })}
      >
        <p>
          Current monthly commitment {money(data.recurringMinor)}. Sign in again after a change to refresh
          report access.
        </p>
      </Submit>
    </>
  )
}
export default function Subscription({ session }: Props) {
  const { status, data, refresh } = useView(session, path, contract)
  const [id, select] = useState('')
  const [notice, inform] = useState('')
  function done() {
    inform('Subscription updated. Review the latest invoice and payment status.')
    refresh()
  }
  const chosen = data?.book.bills.find((item) => item.id === id)
  return (
    <div className="stack">
      <div className="row between">
        <h1>Subscription</h1>
        <Reload refresh={refresh} />
      </div>
      {status}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <section key={data.book.revision} className="stack">
          <h2>
            {data.book.plan} · {data.role} · {data.mode}
          </h2>
          <Facts
            data={{
              group: data.book.group,
              day: data.today,
              revision: data.book.revision,
              monthly: money(data.recurringMinor),
              ...data.entitlements,
              eligibleSeats: data.eligibleSeats,
            }}
          />
          <details>
            <summary>Rates and current estimate (LKR minor units)</summary>
            <Facts data={data.rates} />
            <Facts data={data.estimate} />
          </details>
          <Plan session={session} data={data} refresh={done} />
          <h2>Invoices</h2>
          <List
            items={data.book.bills.map((b) => ({
              id: b.id,
              period: b.period,
              due: b.due,
              total: money(b.totalMinor),
              status: data.balances.find((r) => r.id === b.id)?.status,
            }))}
            action={(item) => (
              <button className="btn" onClick={() => select(String(item.id))}>
                View invoice
              </button>
            )}
          />
          {chosen && <Invoice key={chosen.id} session={session} bill={chosen} data={data} refresh={done} />}
          <details>
            <summary>Plan changes</summary>
            <List items={data.book.assignments} />
          </details>
          <details>
            <summary>Activity</summary>
            <List items={data.book.events} />
          </details>
        </section>
      )}
    </div>
  )
}
