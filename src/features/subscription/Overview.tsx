import { useState } from 'react'
import { CalendarDays, Calculator, ChevronRight } from 'lucide-react'
import { portfolio, scenario } from '../../domain/rules/reconciliation'
import { type Book, estimate } from '../../domain/rules/subscription'

export const money = (amount: number) =>
  'LKR ' + (amount / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const monthLabel = (month: string) =>
  new Date(month + '-01T00:00Z').toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

type Props = { book: Book; today: string }

export function Settlement({ book, today, open }: { open: (id: string) => void } & Props) {
  const totals = portfolio(book, today)
  const gap = book.bills.find((b) => b.id === totals.firstGap)
  return (
    <section className="panel gx-settlement stack noprint" aria-label="Settlement summary">
      <div className="between wrap">
        <div>
          <h2>
            <CalendarDays size={20} />{' '}
            {totals.settledThrough
              ? 'Paid through ' + monthLabel(totals.settledThrough)
              : 'No settled months yet'}
          </h2>
          <p>
            Next close {totals.closes} · Due {totals.due}
          </p>
        </div>
        {gap ? (
          <button className="btn sm" onClick={() => open(gap.id)}>
            Oldest open · {monthLabel(gap.period)} <ChevronRight size={16} />
          </button>
        ) : (
          <strong>All issued months paid</strong>
        )}
      </div>
      {totals.laterPaid > 0 && (
        <small>
          {totals.laterPaid} later {totals.laterPaid === 1 ? 'month is' : 'months are'} paid. The earlier gap
          stays open until fully settled.
        </small>
      )}
      <dl className="gx-summary">
        {(
          [
            ['Received', totals.applied],
            ['Overdue', totals.overdue],
            ['Unconfirmed', totals.pending],
            ['Available to pay', totals.available],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(value)}</dd>
          </div>
        ))}
      </dl>
      {totals.pending > 0 && (
        <small>Unconfirmed payments are still outstanding. Each affected invoice is on hold.</small>
      )}
    </section>
  )
}

export function Forecast({ book, today, roster }: Props & { roster: number }) {
  const plan = book.assignments.at(-1)
  const [seats, setSeats] = useState(String(roster))
  const [day, setDay] = useState(today)
  const [reports, setReports] = useState(plan?.reports ?? false)
  const previous = estimate(book, today.slice(0, 7)).totalMinor
  const close = portfolio(book, today).closes
  function preview() {
    try {
      const quote = scenario(book, today, { day, seats: /^\d+$/.test(seats) ? Number(seats) : 0, reports })
      const delta = quote.current - previous
      return (
        <>
          <dl className="gx-summary">
            <div>
              <dt>Days on proposed terms</dt>
              <dd>{quote.days}</dd>
            </div>
            <div>
              <dt>This month</dt>
              <dd>{money(quote.current)}</dd>
            </div>
            <div>
              <dt>Change this month</dt>
              <dd>
                {delta > 0 ? '+' : ''}
                {money(delta)}
              </dd>
            </div>
            <div>
              <dt>{monthLabel(quote.nextPeriod)}</dt>
              <dd>{money(quote.next)}</dd>
            </div>
          </dl>
          <small>
            {quote.limit === null
              ? 'No active payer on the selected date.'
              : quote.exceedsLimit
                ? 'Above the payer’s monthly limit.'
                : 'Within the payer’s monthly limit.'}{' '}
            This preview cannot change the agreement.
          </small>
        </>
      )
    } catch (e) {
      return <p>{e instanceof Error ? e.message : 'Check the proposed plan.'}</p>
    }
  }
  return (
    <details className="gx-forecast">
      <summary>
        <Calculator size={18} /> Estimate a plan change
      </summary>
      <div className="stack">
        <small>
          Try a seat count or add-on starting this month. Only the current HR count can be accepted below.
        </small>
        <div className="gx-inputs">
          <label className="field">
            Proposed seats
            <input
              type="number"
              min="5"
              max="10000"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
            />
          </label>
          <label className="field">
            Effective date
            <input type="date" value={day} min={today} max={close} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="field">
            Reports add-on
            <select value={reports ? 'yes' : 'no'} onChange={(e) => setReports(e.target.value === 'yes')}>
              <option value="yes">Include</option>
              <option value="no">Exclude</option>
            </select>
          </label>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setSeats(String(roster))
              setDay(today)
              setReports(plan?.reports ?? false)
            }}
          >
            Use HR count
          </button>
        </div>
        <div className="stack" aria-live="polite">
          {preview()}
        </div>
      </div>
    </details>
  )
}
