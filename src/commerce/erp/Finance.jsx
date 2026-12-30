import { UserAccess } from './UserAccess'
import { SeasonalSettings, SettingsTabs } from './SeasonalSettings'
import { TenderSettings } from './TenderSettings'
import { PettySettings } from './PettyCash'
import { StatementSettings } from '../Statements.jsx'
import { grants, permit } from '../access.js'
import { TaxSettings } from './Taxes'
import { BenefitsButton } from './Rewards'
import React, { useState } from 'react'
import { Plus, Download } from 'lucide-react'
import { sum, money, summary, dateKey, methods } from '../domain'
import { useApp, Grid, Field, Form, exportCSV, Print } from '../context'
import { Page } from './Operations'
import { profit } from '../profit.js'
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
function useRange(period = 30) {
  const [from, start] = useState(dateKey(1 - period)),
    [to, end] = useState(dateKey())
  return { from, start, to, end }
}
export function EarningsBand({ from, to, detail = false }) {
  const { db, user } = useApp()
  const { gross, net, capital, roi } = profit(db, from, to)
  return (
    <section className="earnings-band">
      <div>
        <small>Gross profit</small>
        <strong>{money(gross)}</strong>
      </div>
      <div>
        <small>{net < 0 ? 'Net loss' : 'Net profit'}</small>
        <strong className={net < 0 ? 'down' : 'up'}>{money(Math.abs(net))}</strong>
      </div>
      <div>
        <small>Return on investment</small>
        <strong>{roi == null ? '—' : roi.toFixed(2) + '%'}</strong>
      </div>
      <div>
        <small>Capital at period end</small>
        <b>{money(capital)}</b>
        {(!detail || permit(user, 'settings')) && (
          <a href={detail ? '#settings' : '#profit'}>{detail ? 'Edit capital' : 'View P&L'} →</a>
        )}
      </div>
    </section>
  )
}
export function Profit({ period }) {
  const { db } = useApp(),
    range = useRange(period)
  const { from, to } = range,
    data = profit(db, from, to)
  const valid = from && to && from <= to
  const download = () =>
    exportCSV('Profit ' + from + ' to ' + to, [
      ['Period', from, to],
      ['Description', 'LKR'],
      ...data.rows,
      ['Invested capital', data.capital],
      ['ROI %', data.roi?.toFixed(2) ?? 'Unavailable'],
    ])
  return (
    <Page
      title="Profit & ROI"
      note="Management estimate · LKR"
      actions={
        <>
          <Print />
          <button className="btn" disabled={!valid} onClick={download}>
            <Download /> CSV
          </button>
        </>
      }
    >
      <Range {...range} />
      {valid ? (
        <>
          <EarningsBand from={from} to={to} detail />
          <Grid
            compact
            rows={data.rows}
            cols={['Profit and loss · ' + from + ' to ' + to, 'LKR']}
            draw={([k, v]) => [k, <b className={v < 0 ? 'error' : ''}>{money(v)}</b>]}
          />
          <div className="panel stack">
            <h3>How these figures work</h3>
            <p>
              ROI = net profit for this period ÷ invested capital × 100. Dated capital in Management planning
              takes precedence over Settings. Zero capital leaves ROI unavailable.
            </p>
            <p>
              Sales count at completion, including unpaid invoices. Cheque clearance changes cash receipts.
              Procurement is costed as tyres leave stock. Returns count on approval. Expenses include
              incentive payouts when paid.
            </p>
            <small>
              Older records use invoice dates and saved unit costs where completion dates or batch costs are
              missing.
            </small>
            {data.incomplete && (
              <p className="error">
                Some historical replacements or write-offs lack cost data. Their costs are excluded.
              </p>
            )}
          </div>
        </>
      ) : (
        <p>Choose a valid date range.</p>
      )}
    </Page>
  )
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
        <>
          <a className="btn" href="#petty">
            Petty cash
          </a>
          <button className="btn gold" onClick={() => show('Record income or expense', <Entry />)}>
            <Plus /> New entry
          </button>
        </>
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
export function Settings({ seasonal = false, access = false }) {
  const { db, run } = useApp()
  const cfg = db.settings
  if (seasonal) return <SeasonalSettings />
  if (access)
    return (
      <Page title="Settings" note="Users and access rules for this branch.">
        <SettingsTabs access />
        <UserAccess />
      </Page>
    )
  return (
    <Page title="Settings" note="Changes apply to this browser’s demo workspace.">
      <SettingsTabs />
      <div className="panel between wrap">
        <div>
          <h3>Users & access</h3>
          <p>Link ERP logins to HR employees and manage individual ABAC rules.</p>
        </div>
        <a className="btn" href="#settings/access">
          Manage access
        </a>
      </div>
      <div className="panel between wrap">
        <div>
          <h3>Tyre categories</h3>
          <p>Organise stock, move SKUs and manage store visibility.</p>
        </div>
        <a className="btn" href="#tyre-categories">
          Manage categories
        </a>
      </div>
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
          <Field
            title="Invested capital for ROI (LKR)"
            name="capital"
            required
            type="number"
            min="0"
            defaultValue={cfg.capital}
          />
          <small>Demo value. Applies to all reporting periods.</small>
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
      <TenderSettings />
      <StatementSettings />
      <PettySettings />
      <TaxSettings />
      <section className="panel between wrap">
        <h2>Customer loyalty</h2>
        <BenefitsButton />
      </section>
      <div className="panel stack settings">
        <h2>Workspace roles</h2>
        <p>Role permissions · RBAC</p>
        <Grid
          compact
          cols={['Role', 'Order', 'Counter sale', 'Stock change', 'Route', 'Receipt', 'Journal', 'Settings']}
          rows={Object.keys(grants)}
          draw={(role) => [
            <b>{role}</b>,
            ...['checkout', 'Sale', 'stock', 'route', 'paySale', 'journal', 'settings'].map((key) =>
              grants[role].includes(key) ? 'Yes' : '—',
            ),
          ]}
        />
        <h3>Record access · ABAC</h3>
        <p>
          Customers can view only their own orders. Active agents see their assigned deliveries. Journal
          approval requires a different operator and an open posting date.
        </p>
        <small>
          Demo permissions only. Server-side enforcement is required before working with business data.
        </small>
      </div>
    </Page>
  )
}
