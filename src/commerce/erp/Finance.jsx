import React, { useState } from 'react'
import { Plus, Download } from 'lucide-react'
import { sum, money, summary, dateKey, methods } from '../domain'
import { useApp, Grid, Field, Form, exportCSV, Print } from '../context'
import { Page } from './Operations'
import { reports } from './reports.js'

function Entry() {
  const { run } = useApp()
  const [sign, set] = useState('Expense')
  return (
    <Form button="Post entry" submit={(data) => run({ type: 'entry', ...data }, 'Entry posted')}>
      <Field
        title="Entry type"
        name="direction"
        options={['Expense', 'Income']}
        onChange={(e) => set(e.target.value)}
      />
      <Field
        title="Category"
        name="category"
        options={
          sign === 'Expense'
            ? ['Transport', 'Rent', 'Salaries', 'Operations', 'Utilities', 'Maintenance', 'Other']
            : ['Fitting', 'Service', 'Other']
        }
      />
      <Field title="Description" name="note" required maxLength="100" />
      <div className="two">
        <Field title="Amount (LKR)" type="number" required min="1" name="amount" />
        <Field title="Method" name="method" options={methods} />
      </div>
    </Form>
  )
}
function Range({ from, to, start, end }) {
  return (
    <div className="row wrap range">
      <Field
        type="date"
        title="From"
        max={to}
        value={from}
        required
        onChange={(e) => start(e.target.value)}
      />
      <Field type="date" title="To" min={from} value={to} required onChange={(e) => end(e.target.value)} />
    </div>
  )
}
function useRange() {
  const [from, start] = useState(dateKey(-29)),
    [to, end] = useState(dateKey())
  return { from, start, to, end }
}
export function Finance() {
  const { db, show } = useApp()
  const range = useRange()
  const { receipts, spending, net, cash } = summary(db, range.from, range.to)
  const [filter, set] = useState('')
  return (
    <Page
      title="Income & expenses"
      note="Cash received and paid, including customer refunds and supplier payments."
      actions={
        <button className="btn gold" onClick={() => show('Record income or expense', <Entry />)}>
          <Plus /> New entry
        </button>
      }
    >
      <Range {...range} />
      <div className="three">
        {[
          ['Money in', receipts],
          ['Money out', spending],
          ['Net cash flow', net],
        ].map(([title, value]) => (
          <div key={title} className="panel">
            <small>{title}</small>
            <h2>{money(value)}</h2>
          </div>
        ))}
      </div>
      <Grid
        filename="Transactions"
        cols={['Date', 'Category', 'Reference', 'Notes', 'Method', 'Amount (LKR)']}
        rows={cash.filter((r) => !filter || r.category === filter)}
        tools={
          <select aria-label="Category" value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(db.cash.map((c) => c.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        }
        draw={(r) => [
          r.date,
          r.category,
          r.ref,
          r.note || '—',
          r.method,
          <b className={r.amount > 0 ? 'positive' : 'error'}>{money(r.amount)}</b>,
        ]}
        csv={(r) => [r.date, r.category, r.ref, r.note, r.method, r.amount]}
      />
    </Page>
  )
}
export function Reports() {
  const { db } = useApp()
  const range = useRange()
  const list = reports(db, range.from, range.to)
  const [index, set] = useState(0)
  const { title, cols, data, totalAt, snapshot } = list[index]
  return (
    <Page
      title="Reports"
      note="All financial figures are in LKR."
      actions={
        <>
          <Print />
          <button
            className="btn gold"
            disabled={!data.length}
            onClick={() => exportCSV(title, [cols, ...data])}
          >
            <Download />
            Export CSV
          </button>
        </>
      }
    >
      <div className="report-controls row wrap panel noprint">
        <Field
          title="Report"
          options={list.map((x, i) => [i, x.title])}
          value={index}
          onChange={(e) => set(+e.target.value)}
        />
        {!snapshot && <Range {...range} />}
      </div>
      <div className="panel stack report-body">
        <div className="between wrap">
          <div>
            <h2>{title}</h2>
            <small>
              {snapshot ? 'Current balances as of ' + dateKey() : range.from + ' – ' + range.to} ·{' '}
              {data.length} records
            </small>
          </div>
          {totalAt != null && (
            <div>
              <small>{cols[totalAt]}</small>
              <h2>{money(sum(data, (r) => r[totalAt]))}</h2>
            </div>
          )}
        </div>
        <Grid
          compact
          cols={cols}
          rows={data}
          draw={(r) => r.map((v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v))}
        />
        <small>
          HMTP · Demo report. Sales include open orders and exclude cancellations. Returns are reported
          separately. Gross margin excludes delivery fees and operating expenses.
        </small>
      </div>
    </Page>
  )
}
export function Settings() {
  const { db, run } = useApp()
  const cfg = db.settings
  return (
    <Page title="Settings" note="Changes apply to this browser’s demo workspace.">
      <div className="panel stack settings">
        <h2>Documents & checkout</h2>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            run(
              { type: 'settings', ...Object.fromEntries(new FormData(e.currentTarget)) },
              'Settings updated',
            )
          }}
        >
          <Field title="Business name" name="name" required defaultValue={cfg.name} />
          <Field title="Showroom address" name="address" required defaultValue={cfg.address} />
          <Field title="Phone" name="phone" required defaultValue={cfg.phone} />
          <div className="two">
            <Field
              name="fee"
              title="Delivery fee (LKR)"
              required
              type="number"
              min="0"
              defaultValue={cfg.fee}
            />
            <Field
              title="Quote validity (days)"
              type="number"
              min="1"
              max="365"
              name="valid"
              defaultValue={cfg.valid}
              required
            />
          </div>
          <button className="btn gold">Save settings</button>
        </form>
      </div>
      <div className="panel stack settings">
        <h2>Workspace roles</h2>
        <p>
          <b>Manager</b> · All operations, financial reports and settings.
        </p>
        <p>
          <b>Sales</b> · Customer orders, invoices, quotations, receipts and returns.
        </p>
        <p>
          <b>Inventory</b> · Stock, adjustments, transfers, procurement and suppliers.
        </p>
        <small>
          Demo role views only. Server-side access controls are required before using business data.
        </small>
      </div>
    </Page>
  )
}
