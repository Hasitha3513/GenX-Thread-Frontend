import { save } from '../../services/storage/download'
import { useEffect, useState } from 'react'
import { ArrowRight, FileText, ShieldCheck, Wallet, Users, Clock, Printer } from 'lucide-react'
import { Page } from '../../components/common/Page'
import { dateKey } from '../../commerce/workspace'
import { currentBranch } from '../../services/storage/browser'
import {
  persistPeriods,
  readBook,
  watchBook,
  storeChange,
  inventorySeats,
} from '../../services/storage/subscription'
import {
  candidate,
  member,
  projection,
  parseAmount,
  paymentReference,
  shift,
  change,
  estimate,
  invoiceView,
  status,
  reportsRate,
  seatRate,
  type Identity,
  type Book,
  type Command,
} from '../../domain/rules/subscription'
import { exportCSV } from '../../commerce/context'
import {
  filterBills,
  filters,
  portfolio,
  statement,
  subscriptionAlerts,
  type Filter,
} from '../../domain/rules/reconciliation'
import { Forecast, Settlement, money, monthLabel } from './Overview'
import './subscription.css'

type Account = { role: 'payer' | 'owner'; book: Book; today: string; user: Identity }
type Access = Account | 'error' | null

function access(user: Identity): Access {
  const branch = currentBranch()
  const possible = candidate(user, branch)
  if (!possible) return null
  try {
    const book = readBook()
    const role = member(user, branch, book, dateKey())
    return role ? { role, book, today: dateKey(), user } : null
  } catch {
    return possible === 'owner' ? 'error' : null
  }
}
export function useSubscription(user: Identity) {
  const [, refresh] = useState(0)
  const eligible = candidate(user, currentBranch())
  const [failed, setFailed] = useState(false)
  const period = dateKey().slice(0, 7)
  useEffect(() => {
    if (eligible === 'owner')
      void persistPeriods().then(
        () => setFailed(false),
        () => setFailed(true),
      )
  }, [eligible, period])
  useEffect(() => {
    if (eligible) return watchBook(() => refresh((n) => n + 1))
  }, [eligible])
  return failed && eligible === 'owner' ? ('error' as const) : access(user)
}
export function billingNotices(account: Access) {
  if (!account || account === 'error') return []
  return subscriptionAlerts(account.book, account.today).map((a) => ({
    ...a,
    id: 'tread-' + a.id,
    icon: Clock,
    page: 'subscription',
  }))
}
export function SubscriptionNotice({ account }: { account: Access }) {
  if (!account) return null
  if (account === 'error')
    return (
      <a className="gx-alert" href="#subscription">
        Subscription records unavailable. Review saved data.
      </a>
    )
  const { book, today } = account
  const due = book.bills.filter((b) => projection(b, today).outstandingMinor)
  const first = due.at(-1)
  const expiry = subscriptionAlerts(book, today).find((a) => a.id.startsWith('expiry-'))
  if (!first)
    return expiry ? (
      <a className="gx-alert noprint" href="#subscription">
        <Clock size={18} />
        {expiry.title} · {expiry.detail}
        <ArrowRight size={18} />
      </a>
    ) : null
  const pending = due.some((b) => projection(b, today).exposureMinor > 0)
  return (
    <a className="gx-alert noprint" href="#subscription">
      <Clock size={18} />
      <span>
        GenX Tread ·{' '}
        {pending
          ? 'Payment check pending. Do not pay that invoice again.'
          : status(first, today) +
            ' · ' +
            money(due.reduce((n, b) => n + projection(b, today).outstandingMinor, 0)) +
            ' outstanding · Earliest due ' +
            first.due}
      </span>
      <ArrowRight size={18} />
    </a>
  )
}
type Roster = Parameters<typeof inventorySeats>[0]
export function Subscription({ account, root }: { account: Access; root: Roster }) {
  if (!account) return null
  if (account === 'error')
    return (
      <Page title="Subscription">
        <p role="alert">
          The HMTP billing record could not be verified. Saved data has been left untouched. Check this
          browser’s storage or contact your administrator.
        </p>
      </Page>
    )
  return <Billing key={account.role} account={account} roster={inventorySeats(root)} />
}
function Billing({ account, roster }: { account: Account; roster: number }) {
  const { book, user, role, today } = account
  const [selected, select] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [reference, setReference] = useState('')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [ask, setAsk] = useState<{ label: string; command: Command; revision: number; day: string } | null>(
    null,
  )
  const [expiry, setExpiry] = useState(dateKey(30))
  const [limit, setLimit] = useState('50000')
  const [amount, setAmount] = useState('')
  const [timeout, setTimeoutMode] = useState(false)
  const matches = filterBills(book, today, query, filter)
  const bill = matches.find((b) => b.id === selected) || matches[0] || book.bills[0]
  const noMatches = matches.length === 0
  // Never carry a payment draft onto a different invoice after a cross-tab update.
  useEffect(() => {
    setReference('')
    setTimeoutMode(false)
    setAmount('')
    setAsk(null)
  }, [bill?.id])
  function pick(id: string) {
    select(id)
    setAmount('')
    setReference('')
    setTimeoutMode(false)
    setAsk(null)
    setMessage('')
  }
  function clearFilters(id = '') {
    setQuery('')
    setFilter('all')
    pick(id)
  }
  const plan = book.assignments.at(-1)
  if (!bill || !plan) return null
  const summary = projection(bill, today)
  const pending = bill.payments.find((p) => p.state === 'UNKNOWN')
  const month = today.slice(0, 7)
  const preview = estimate(book, month)
  const total = portfolio(book, today).outstanding
  const payer = role === 'payer'
  const grant = book.payer && book.payer.expires > today ? book.payer : null
  const rate = plan.seats * seatRate + (plan.reports ? reportsRate : 0)
  function review(label: string, command: Command) {
    try {
      change(book, user, 'HQ', command, today)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Check details.')
      return
    }
    setMessage('')
    setAsk({ label, command, revision: book.revision, day: today })
  }
  async function commit() {
    if (!ask || working) return
    setWorking(true)
    try {
      if (ask.revision !== book.revision || dateKey() !== ask.day)
        throw Error('The billing details changed. Review the updated figures.')
      await storeChange(book, ask.command)
      setAmount('')
      setTimeoutMode(false)
      setReference('')
      if (ask.command.type === 'pay' || ask.command.type === 'resolve') clearFilters(ask.command.id)
      setMessage('Saved in this browser.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to save. Check browser storage.')
    } finally {
      setWorking(false)
      setAsk(null)
    }
  }
  function requestPlan(cmd: Command, title: string) {
    try {
      review(title + ' ' + planPreview(cmd), cmd)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Check plan.')
    }
  }
  function planPreview(cmd: Command) {
    const next = change(book, user, 'HQ', cmd, today)
    const following = shift(month, 1)
    return (
      'New ' +
      monthLabel(month) +
      ' estimate · ' +
      money(estimate(next, month).totalMinor) +
      ' · ' +
      monthLabel(following) +
      ' · ' +
      money(estimate(next, following).totalMinor)
    )
  }
  const addon = { type: 'addon' as const, enabled: !plan.reports }
  const seats = { type: 'seats' as const, count: roster }
  const confirmation = ask ? (
    <div className="gx-review" role="group" aria-label="Confirm subscription change">
      <strong>{ask.label}</strong>
      <div className="row wrap">
        <button type="button" disabled={working} className="btn gold sm" onClick={commit}>
          Confirm change
        </button>
        <button type="button" className="btn sm" disabled={working} onClick={() => setAsk(null)}>
          Cancel
        </button>
      </div>
    </div>
  ) : null
  return (
    <Page title="Subscription" note="GenX Tread · Heavy Machinery Tyre Point · HMTP-G1 · Monthly">
      <div className="gx-billing stack">
        <div className="gx-metrics noprint">
          <div>
            <Wallet />
            Total outstanding<strong>{money(total)}</strong>
            <small>All issued invoices</small>
          </div>
          <div>
            <Users />
            Assigned seats<strong>{plan.seats}</strong>
            <small>{money(seatRate)} per month each</small>
          </div>
          <div>
            <FileText />
            {monthLabel(month)} estimate<strong>{money(preview.totalMinor)}</strong>
            <small>Recurring rate {money(rate)}</small>
          </div>
        </div>
        <Settlement
          book={book}
          today={today}
          open={(id) => {
            clearFilters(id)
            requestAnimationFrame(() => document.getElementById('gx-invoice-heading')?.focus())
          }}
        />
        <div className="gx-views">
          <div className="stack noprint">
            <section className="panel stack">
              <div className="between wrap">
                <h2>Invoice history</h2>
                <button
                  type="button"
                  className="btn sm"
                  disabled={noMatches}
                  onClick={() => exportCSV('Tread-HMTP-' + today, statement(matches, today))}
                >
                  Statement CSV
                </button>
              </div>
              <label className="field">
                Find an invoice
                <input
                  type="search"
                  placeholder="Month, invoice or reference"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    pick('')
                  }}
                />
              </label>
              <label className="field">
                Invoice status
                <select
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value as Filter)
                    pick('')
                  }}
                >
                  {Object.entries(filters).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="between wrap">
                <small role="status">
                  {matches.length} of {book.bills.length} · CSV follows filters
                </small>
                {(query || filter !== 'all') && (
                  <button type="button" className="btn sm" onClick={() => clearFilters()}>
                    Clear filters
                  </button>
                )}
              </div>
              <div className="gx-list">
                {matches.map((b) => (
                  <button type="button" key={b.id} aria-pressed={bill.id === b.id} onClick={() => pick(b.id)}>
                    <span>
                      {monthLabel(b.period)}
                      <small>{b.id}</small>
                    </span>
                    <span>
                      {money(b.totalMinor)}
                      <small>{status(b, today)}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section className="panel stack">
              <h2>
                <ShieldCheck size={20} /> Billing access
              </h2>
              <p>
                {grant
                  ? 'accounts.HMTP · ' + money(grant.limit) + ' limit · expires ' + grant.expires
                  : book.payer
                    ? 'Payer appointment expired.'
                    : 'No payer appointed.'}
              </p>
              {!payer && (
                <>
                  <small>
                    Only the appointed Accounts desk can accept prices or simulate payments for this company.
                    The limit applies to each payment and the monthly commitment.
                  </small>
                  {!grant && (
                    <>
                      <label className="field">
                        Limit in LKR
                        <input
                          inputMode="decimal"
                          value={limit}
                          disabled={!!ask}
                          onChange={(e) => setLimit(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        Expires at local midnight
                        <input
                          type="date"
                          min={dateKey(1)}
                          value={expiry}
                          disabled={!!ask}
                          onChange={(e) => setExpiry(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  <button
                    className="btn sm"
                    disabled={!!ask}
                    onClick={() => {
                      if (grant) {
                        review('Remove billing access from accounts.HMTP?', { type: 'payer', enabled: false })
                        return
                      }
                      try {
                        const value = parseAmount(limit)
                        review(
                          'Appoint accounts.HMTP until ' + expiry + ' with a ' + money(value) + ' limit?',
                          { type: 'payer', enabled: true, expires: expiry, limit: value },
                        )
                      } catch (e) {
                        setMessage(e instanceof Error ? e.message : 'Check the limit.')
                      }
                    }}
                  >
                    {grant ? 'Revoke payer' : 'Appoint Accounts'}
                  </button>
                </>
              )}
              {ask?.command.type === 'payer' && confirmation}
            </section>
          </div>
          {noMatches ? (
            <section className="panel noprint">
              <h2>No matching invoices</h2>
              <p>Change the status or search for another reference.</p>
            </section>
          ) : (
            <section className="panel gx-invoice stack" key={bill.id}>
              <div className="between wrap">
                <div>
                  <small>GenxSolutions · Demo invoice</small>
                  <h2 id="gx-invoice-heading" tabIndex={-1}>
                    {bill.id}
                  </h2>
                </div>
                <div className="row wrap noprint">
                  <button
                    className="btn sm"
                    onClick={() =>
                      save(JSON.stringify(invoiceView(book, bill.id, new Date()), null, 2), bill.id + '.json')
                    }
                  >
                    Invoice JSON
                  </button>
                  <button className="btn sm noprint" onClick={() => window.print()}>
                    <Printer size={16} /> Print invoice
                  </button>
                </div>
              </div>
              <div className="between wrap">
                <strong>{monthLabel(bill.period)}</strong>
                <span>
                  Due {bill.due} · {status(bill, today)}
                </span>
              </div>
              <div className="gx-lines">
                {bill.lines.map((line) => (
                  <div key={line.kind}>
                    <span>{line.label}</span>
                    <b>{money(line.grossMinor)}</b>
                  </div>
                ))}
                <div>
                  <strong>Invoice total</strong>
                  <b>{money(bill.totalMinor)}</b>
                </div>
                <div>
                  Payments applied<b>{money(summary.appliedMinor)}</b>
                </div>
                <div>
                  Outstanding<b>{money(summary.outstandingMinor)}</b>
                </div>
              </div>
              {summary.outstandingMinor > 0 && (
                <small>
                  Available to pay · {money(summary.availableMinor)}{' '}
                  {summary.overdueMinor > 0 ? ' · Past due' : ''}
                </small>
              )}
              {bill.payments.map((p) => (
                <small key={p.ref}>
                  {p.day} · {p.ref} · {money(p.amount)} · {p.state}
                </small>
              ))}
              {pending ? (
                <div className="gx-review">
                  <strong>Payment check pending · {money(pending.amount)}</strong>
                  <p>
                    Do not retry or send a bank transfer. The electronic limit is zero until this payment is
                    resolved.
                  </p>
                  {payer && (
                    <div className="row wrap noprint">
                      {[true, false].map((success) => (
                        <button
                          key={String(success)}
                          className="btn sm"
                          disabled={!!ask}
                          onClick={() =>
                            review(
                              'Simulate ' + (success ? 'success' : 'failure') + ' for ' + pending.ref + '?',
                              { type: 'resolve', id: bill.id, ref: pending.ref, success },
                            )
                          }
                        >
                          Simulate {success ? 'success' : 'failure'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                payer &&
                summary.availableMinor > 0 && (
                  <form
                    className="gx-pay noprint"
                    onSubmit={(event) => {
                      event.preventDefault()
                      try {
                        const value = parseAmount(amount)
                        if (value > summary.availableMinor)
                          throw Error('Amount exceeds this invoice balance.')
                        let sequence = book.revision + 1
                        const prefix = 'GX-' + bill.period + '-'
                        const used = new Set(
                          book.bills.flatMap((b) => b.payments.map((a) => a.ref.toUpperCase())),
                        )
                        while (used.has(prefix + sequence)) sequence++
                        const ref = paymentReference(reference.trim() || prefix + sequence)
                        review(
                          'Reference ' +
                            ref +
                            ' · Simulate ' +
                            money(value) +
                            ' on ' +
                            bill.id +
                            (timeout ? ' with a timeout?' : '?'),
                          {
                            type: 'pay',
                            id: bill.id,
                            amount: value,
                            timeout,
                            ref,
                          },
                        )
                      } catch (e) {
                        setMessage(e instanceof Error ? e.message : 'Check amount.')
                      }
                    }}
                  >
                    <label className="field">
                      Amount in LKR
                      <input
                        required
                        inputMode="decimal"
                        disabled={!!ask}
                        value={amount}
                        placeholder={(summary.availableMinor / 100).toFixed(2)}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Demo outcome
                      <select
                        disabled={!!ask}
                        value={timeout ? 'timeout' : 'success'}
                        onChange={(e) => setTimeoutMode(e.target.value === 'timeout')}
                      >
                        <option value="success">Confirmed</option>
                        <option value="timeout">Timeout</option>
                      </select>
                    </label>
                    <label className="field">
                      Demo reference (optional)
                      <input
                        placeholder="Generate automatically"
                        maxLength={64}
                        disabled={!!ask}
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                      />
                    </label>
                    <button disabled={!!ask} className="btn gold sm">
                      Review payment
                    </button>
                  </form>
                )
              )}
              {(ask?.command.type === 'pay' || ask?.command.type === 'resolve') && confirmation}
              {summary.outstandingMinor > 0 && (
                <details className="noprint">
                  <summary>Manual payment information</summary>
                  <p>
                    Use the invoice ID for matching only. Bank receipts need independent verification. No real
                    transfer instructions or payment gateway are connected.
                  </p>
                </details>
              )}
              <small>Sample subscription only · Zero-tax demo policy · No money moves.</small>
            </section>
          )}
        </div>
        <section className="panel stack noprint">
          <h2>Plan & seats</h2>
          <p>
            {roster} eligible accounts across branches · {plan.seats} contracted seats · Reports{' '}
            {plan.reports ? 'on' : 'off'}
          </p>
          <small>
            Five desk licenses plus distinct enabled staff accounts linked to HR. Store customers, agents and
            employee self-service accounts are excluded. This quote uses approved counts, not login frequency.
            Changes take effect today in Sri Lanka. Previous bills stay fixed.
          </small>
          <Forecast
            key={today + '-' + book.revision + '-' + roster}
            book={book}
            today={today}
            roster={roster}
          />
          {payer && (
            <div className="row wrap">
              {roster !== plan.seats && (
                <button
                  disabled={!!ask}
                  className="btn"
                  onClick={() => requestPlan(seats, 'Accept ' + roster + ' seats?')}
                >
                  Review {roster} seats
                </button>
              )}
              <button
                disabled={!!ask}
                className="btn"
                onClick={() => requestPlan(addon, (plan.reports ? 'Remove' : 'Add') + ' Reports?')}
              >
                {plan.reports ? 'Remove' : 'Add'} reports · {money(reportsRate)} / month
              </button>
            </div>
          )}
          {(ask?.command.type === 'seats' || ask?.command.type === 'addon') && confirmation}
          {book.events.length > 0 && (
            <details>
              <summary>Subscription activity ({book.events.length})</summary>
              {book.events.map((e) => (
                <p key={e.revision}>
                  {e.day} · {e.actor}.HMTP · {e.detail}
                </p>
              ))}
            </details>
          )}
        </section>
        <div className="gx-message noprint" role="status">
          {message}
        </div>
      </div>
    </Page>
  )
}
