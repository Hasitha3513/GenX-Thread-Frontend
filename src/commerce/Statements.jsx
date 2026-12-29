import React, { useState } from 'react'
import { BookOpen, Download } from 'lucide-react'
import { useApp, Field, Print, Grid, exportCSV, Badge } from './context'
import { money, dateKey, openBalance } from './domain'
import { statement, saleTerms, mayView } from './statements.js'
import { DocButton } from './Documents'
import './statements.css'

export function LedgerLink({ id }) {
  const { db, user } = useApp()
  return mayView(db, user, id) && user.role !== 'Customer' ? (
    <a className="btn sm" href={'#ledgers/' + encodeURIComponent(id)}>
      <BookOpen /> Ledger
    </a>
  ) : null
}
export function StatementSettings() {
  const { db, run } = useApp()
  const cfg = db.statements
  return (
    <section className="panel stack settings">
      <h2>Customer ledgers</h2>
      <form
        key={JSON.stringify(cfg)}
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          run(
            {
              type: 'statementSettings',
              days: data.get('days'),
              sales: data.has('sales'),
              accounts: data.has('accounts'),
              customer: data.has('customer'),
            },
            'Statement preferences saved',
          )
        }}
      >
        <Field
          title="Default period"
          name="days"
          defaultValue={cfg.days}
          options={[
            [0, 'All dates'],
            [7, 'Last 7 days'],
            [30, 'Last 30 days'],
            [90, 'Last 90 days'],
            [365, 'Last 365 days'],
          ]}
        />
        {[
          ['accounts', 'Accounts can view and export customer ledgers'],
          ['sales', 'Sales can view and export customer ledgers'],
          ['customer', 'Customers can view and export their own statement'],
        ].map(([key, label]) => (
          <label key={key} className="row">
            <input name={key} type="checkbox" defaultChecked={cfg[key]} />
            {label}
          </label>
        ))}
        <small>
          These controls apply to statements. Existing invoice and order history access stays unchanged.
        </small>
        <button className="btn gold">Save ledger settings</button>
      </form>
    </section>
  )
}
function display(v) {
  return v ? money(v) : '—'
}
export function Statements({ selected = '' }) {
  const { db, user } = useApp()
  const self = user.role === 'Customer'
  const [from, start] = useState(db.statements.days ? dateKey(1 - db.statements.days) : '')
  const [to, end] = useState(dateKey())
  const [group, filter] = useState('')
  const [tab, set] = useState('Ledger')
  const id = self ? user.id : selected
  if (!mayView(db, user, id)) return null
  const name = id ? db.customers.find((c) => c.id === id)?.name || (self ? user.name : id) : 'All customers'
  const valid = !from || !to || from <= to
  const s = statement(db, user, id, valid ? from : '', to || '9999', group)
  const choose = (value) => {
    location.hash = value ? 'ledgers/' + encodeURIComponent(value) : 'ledgers'
  }
  const person = (r) => (
    <>
      {!id && <small>{r.name}</small>}
      <DocButton d={{ id: r.invoice || r.doc || r.id }} />
    </>
  )
  const items = (d) => d.lines.map((l) => l.qty + ' × ' + l.label).join(', ')
  const tables = {
    Ledger: {
      rows: s.activity,
      cols: ['Date', 'Invoice', 'Activity', 'Sale terms', 'Debit', 'Credit', 'Balance'],
      draw: (r) => [
        r.date,
        person(r),
        <>
          {r.kind}
          <small>{[r.ref !== r.invoice ? r.ref : '', r.method, r.note].filter(Boolean).join(' · ')}</small>
        </>,
        r.terms,
        display(r.debit),
        display(r.credit),
        <b>{money(r.balance)}</b>,
      ],
      fields: [
        'Date',
        'Customer',
        'Invoice',
        'Activity',
        'Reference',
        'Terms',
        'Method',
        'Note',
        'Debit',
        'Credit',
        'Balance',
      ],
      csv: (r) => [
        r.date,
        r.name,
        r.invoice,
        r.kind,
        r.ref,
        r.terms,
        r.method,
        r.note,
        r.debit,
        r.credit,
        r.balance,
      ],
    },
    'Sales history': {
      rows: s.sales,
      cols: ['Issued', 'Invoice', 'Tyres', 'Sale terms', 'Status', 'Total', 'Paid now', 'Due now'],
      draw: (d) => [
        d.date,
        person(d),
        <span className="st-items">{items(d)}</span>,
        <>
          {saleTerms(d)}
          <small>{d.dueDate && 'Due ' + d.dueDate}</small>
        </>,
        <Badge>{d.status}</Badge>,
        money(d.total),
        money(d.paid),
        money(openBalance(d)),
      ],
      fields: [
        'Issued',
        'Customer',
        'Invoice',
        'Tyres',
        'Terms',
        'Due date',
        'Status',
        'Total',
        'Paid now',
        'Due now',
      ],
      csv: (d) => [
        d.date,
        d.name,
        d.id,
        items(d),
        saleTerms(d),
        d.dueDate,
        d.status,
        d.total,
        d.paid,
        openBalance(d),
      ],
    },
    Payments: {
      rows: s.receipts,
      cols: ['Date', 'Invoice', 'Reference', 'Sale terms', 'Payment', 'Received', 'Paid back'],
      draw: (r) => [
        r.date,
        person(r),
        r.ref,
        r.terms,
        <>
          {r.method}
          <small>{r.kind}</small>
        </>,
        display(r.credit),
        display(r.debit),
      ],
      fields: [
        'Date',
        'Customer',
        'Invoice',
        'Reference',
        'Terms',
        'Payment',
        'Type',
        'Received',
        'Paid back',
      ],
      csv: (r) => [r.date, r.name, r.invoice, r.ref, r.terms, r.method, r.kind, r.credit, r.debit],
    },
    Returns: {
      rows: s.returns,
      cols: ['Requested', 'Invoice', 'Return', 'Tyre & reason', 'Terms', 'Status', 'Change'],
      draw: (r) => [
        r.date,
        person(r),
        <>
          {r.id}
          <small>{r.exchange ? 'Exchange' : 'Refund'}</small>
        </>,
        <span className="st-items">
          {r.qty} × {r.label}
          <small>{r.reason}</small>
        </span>,
        r.terms,
        <>
          <Badge>{r.status}</Badge>
          <small>{r.resolved}</small>
        </>,
        r.status === 'Approved' ? money(r.delta) : '—',
      ],
      fields: [
        'Requested',
        'Customer',
        'Invoice',
        'Return',
        'Type',
        'Qty',
        'Tyre',
        'Reason',
        'Terms',
        'Status',
        'Approved',
        'Change',
      ],
      csv: (r) => [
        r.date,
        r.name,
        r.doc,
        r.id,
        r.exchange ? 'Exchange' : 'Refund',
        r.qty,
        r.label,
        r.reason,
        r.terms,
        r.status,
        r.resolved,
        r.delta,
      ],
    },
    'By customer': {
      rows: s.breakdown,
      cols: ['Customer', 'Opening', 'Debit', 'Credit', 'Closing'],
      draw: (r) => [
        <button
          className="link"
          onClick={() => {
            choose(r.id)
            set('Ledger')
          }}
        >
          {r.name}
        </button>,
        money(r.opening),
        money(r.debit),
        money(r.credit),
        <b>{money(r.closing)}</b>,
      ],
      csv: (r) => [r.name, r.opening, r.debit, r.credit, r.closing],
    },
  }
  const active = id && tab === 'By customer' ? 'Ledger' : tab
  const t = tables[active]
  const period = (from || 'First entry') + ' to ' + (to || 'latest')
  const analysis = [
    ['Cash invoices incl. COD', s.activityTotals.cash],
    ['Credit invoices', s.activityTotals.credit],
    ['Other invoices', s.activityTotals.other],
    ['Cancellations', -s.activityTotals.cancelled],
    ['Returns & exchanges', s.activityTotals.adjustments],
    ['Payments received', s.activityTotals.received],
    ['Refunds paid', s.activityTotals.refunded],
  ]
  const exportRows = () =>
    exportCSV('HMTP ' + active + ' ' + name, [
      [db.settings.name, name, id, period, group || 'All sale types'],
      ['Opening', 'Debit', 'Credit', 'Closing'],
      [s.opening, s.debit, s.credit, s.closing],
      ...analysis,
      [],
      t.fields || t.cols,
      ...t.rows.map(t.csv),
    ])
  return (
    <section className="statement stack">
      <div className="between wrap">
        <div>
          <h1>{self ? 'My statement' : 'Customer ledgers'}</h1>
          <p>Invoice balances and payments in LKR</p>
        </div>
        <div className="row wrap noprint">
          {self ? (
            <a className="btn" href="#orders">
              My account
            </a>
          ) : user.role === 'Manager' ? (
            <a className="btn" href="#settings">
              Settings
            </a>
          ) : null}
          {valid && (
            <>
              <Print />
              <button className="btn gold" onClick={exportRows}>
                <Download />
                Export CSV
              </button>
            </>
          )}
        </div>
      </div>
      <div className="panel row wrap st-filters noprint">
        {!self && (
          <Field
            title="Customer"
            value={id}
            onChange={(e) => choose(e.target.value)}
            options={[['', 'All customers'], ...db.customers.map((c) => [c.id, c.name + ' · ' + c.id])]}
          />
        )}
        <Field
          title="Sale type"
          value={group}
          onChange={(e) => filter(e.target.value)}
          options={[
            ['', 'All sale types'],
            ['Cash', 'Cash incl. pickup & COD'],
            'Credit',
            'Cheque',
            'Bank transfer',
            ['Card demo', 'Card'],
          ]}
        />
        <Field title="From" type="date" value={from} max={to} onChange={(e) => start(e.target.value)} />
        <Field title="To" type="date" value={to} min={from} onChange={(e) => end(e.target.value)} />
        <button
          className="btn"
          onClick={() => {
            start('')
            end('')
            filter('')
          }}
        >
          Reset filters
        </button>
      </div>
      {!valid ? (
        <p className="error">Choose an end date on or after the start date.</p>
      ) : (
        <>
          <div>
            <h2>{name}</h2>
            <small>
              {db.settings.name} · {period} · {group || 'All sale types'}
            </small>
          </div>
          <div className="st-summary">
            {[
              ['Opening balance', s.opening],
              ['Debits', s.debit],
              ['Credits', s.credit],
              ['Closing balance', s.closing],
              ['Unallocated deposits', s.unapplied],
            ].map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{money(n)}</strong>
              </div>
            ))}
          </div>
          <details className="panel st-details">
            <summary>Cash, credit and returns breakdown</summary>
            <div>
              {analysis.map(([label, value]) => (
                <div key={label} className="between">
                  <small>{label}</small>
                  <strong>{money(value)}</strong>
                </div>
              ))}
            </div>
            <small>
              Invoice amounts use the original sale terms. Cash on delivery can still be outstanding. Payments
              use the date funds were received.
            </small>
          </details>
          <div className="row wrap noprint">
            {Object.keys(tables)
              .filter((k) => k !== 'By customer' || !id)
              .map((k) => (
                <button
                  key={k}
                  aria-pressed={active === k}
                  className={'btn ' + (active === k ? 'dark' : '')}
                  onClick={() => set(k)}
                >
                  {k}
                </button>
              ))}
          </div>
          <div>
            <strong>
              {active} · {t.rows.length}
            </strong>
            <small>
              {active === 'Returns'
                ? 'By request date. Approved changes post on the approval date.'
                : active === 'Sales history'
                  ? 'By issue date. Paid and due show current invoice status.'
                  : active === 'Payments'
                    ? 'Actual payment methods by settlement date. Pending cheques are excluded.'
                    : 'Positive balances are owed to the shop. Includes open orders. Returns and refunds appear separately.'}
            </small>
          </div>
          <Grid compact cols={t.cols} rows={t.rows} draw={t.draw} />
        </>
      )}
    </section>
  )
}
