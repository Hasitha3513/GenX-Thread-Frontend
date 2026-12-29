import React, { useState } from 'react'
import { ChartNoAxesCombined, TriangleAlert, CheckCheck } from 'lucide-react'
import {
  Desk,
  Act,
  Field,
  Form,
  Table,
  Button,
  Metrics,
  BarList,
  Picker,
  useApp,
  records,
  num,
  when,
  note,
  select,
  money,
  dateKey,
} from './kit'
import {
  branches,
  demand,
  areas,
  supplierStats,
  territory,
  planRoute,
  reportRows,
  reportSources,
  payEstimate,
} from './management'
import { total } from './core'
import { sheet } from './finance'
import { profit } from '../profit'
import { batchValue } from '../batches'
import { decision, approvalText } from './Finance'
import { ReturnReview } from '../erp/Operations'
import { CountDecision } from './Stock'
import { alerts, openBalance } from '../domain'
import { adjustment } from '../billing'
import { handed, collections, received } from './counter'
export function Owner() {
  const { db, user, root, changeBranch } = useApp(),
    [period, set] = useState(30)
  const from = dateKey(1 - period),
    today = dateKey()
  const data = branches(root).map((b) => ({
    expenses: -total(
      b.cash.filter((c) => c.category === 'Expense' && c.date >= from && c.date <= today),
      'amount',
    ),
    id: b.branchId || 'HQ',
    name: b.branchName || 'Colombo',
    ...profit(b, from, today),
    stock: batchValue(b),
    low: alerts(b).length,
    cash: sheet(b).cash,
    ar: total(
      b.docs.filter((x) => x.type === 'Sale'),
      openBalance,
    ),
    cod: total(collections(b), (c) => c.amount - handed(b, c.id)),
  }))
  const active = data.find((x) => x.id === (db.branchId || 'HQ'))
  const due = db.docs.filter((d) => d.dueDate && d.dueDate < today && openBalance(d)).length
  return (
    <Desk
      title="Owner dashboard"
      note="Compare branch performance. Cash reflects recorded opening entries and movements."
      actions={
        <Field
          title="Performance window"
          options={[
            [1, 'Today'],
            [7, '7 days'],
            [30, '30 days'],
            [90, '90 days'],
          ]}
          value={period}
          onChange={(e) => set(+e.target.value)}
        />
      }
    >
      <div className="op-banner">
        <div>
          <small>
            All branches · {from} to {today}
          </small>
          <h2>{money(total(data, 'net'))}</h2>
          <p>Net profit · {money(total(data, 'revenue'))} revenue</p>
        </div>
        <ChartNoAxesCombined size={64} />
      </div>
      <Metrics
        items={[
          ['Cash & bank', money(total(data, 'cash'))],
          ['Customer balances', money(total(data, 'ar'))],
          ['Stock value', money(total(data, 'stock'))],
          ['COD awaiting handover', money(total(data, 'cod'))],
        ]}
      />
      <div className="between wrap">
        <h2>Branches</h2>
        {!db.branchId && (
          <Act
            primary
            op="Add branch"
            fields={[['name', 'Branch name'], ['address', 'Address'], num('capital', 'Invested capital', 0)]}
            info={
              <p>Copies product, contact and settings data. Opening stock and transactions start empty.</p>
            }
          />
        )}
      </div>
      <Table
        headers="Branch|Revenue|Operating expenses|Net profit|ROI|Stock value|Low SKUs"
        rows={data.map((x) => [
          x.name,
          money(x.revenue),
          money(x.expenses),
          money(x.net),
          x.roi == null ? '—' : x.roi.toFixed(2) + '%',
          money(x.stock),
          x.low,
        ])}
        actions={([name]) =>
          active.name === name ? (
            <b>Current</b>
          ) : (
            <Button onClick={() => changeBranch(data.find((x) => x.name === name).id)}>Switch</Button>
          )
        }
      />
      <Outcome from={from} to={today} />
      <div className="op-layout">
        <BarList data={data.map((x) => [x.name, x.net])} />
        <div className="panel stack">
          <h2>{active.name} · Attention</h2>
          {[
            [active.low + ' low stock items', 'alerts'],
            [due + ' overdue credit invoices', 'credit'],
            [pending(db, user).length + ' decisions', 'approvals'],
            [money(active.cod) + ' delivery cash to settle', 'tills'],
          ].map(([msg, url]) => (
            <a className="row" key={url} href={'#' + url}>
              <TriangleAlert size={18} />
              {msg}
            </a>
          ))}
        </div>
      </div>
    </Desk>
  )
}
function MapView({ data }) {
  const [area, set] = useState('')
  const max = Math.max(1, ...data.map((x) => x.value)),
    current = data.find((x) => x.name === area)
  return (
    <div className="op-layout">
      <div className="panel op-geo">
        <svg viewBox="0 0 290 365" role="img" aria-label="Sri Lanka sales by approximate area">
          <defs>
            <pattern id="grid" width="19" height="19" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r=".7" fill="#596676" />
            </pattern>
          </defs>
          <rect width="290" height="365" fill="url(#grid)" />
          <path
            d="M36 24L61 22 85 33 107 56 124 78 143 101 160 112 167 127 177 115 187 144 209 172 230 219 231 259 222 288 202 311 177 327 131 349 95 340 74 327 59 304 57 273 47 245 43 210 38 181 50 192 55 168 61 143 72 125 61 104 70 94 74 70 82 53 67 43 60 34Z"
            fill="#314359"
            stroke="#7491ad"
            strokeWidth="1.3"
          />
          {data
            .filter((x) => Array.isArray(areas[x.name]))
            .map((r) => {
              const [cx, cy] = areas[r.name]
              return (
                <g
                  tabIndex="0"
                  role="button"
                  aria-label={r.name}
                  key={r.name}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') set(r.name)
                  }}
                  onClick={() => set(r.name)}
                  style={{ cursor: 'pointer' }}
                >
                  <title>{r.name + ' · ' + money(r.value)}</title>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={7 + 15 * Math.sqrt(Math.max(0, r.value) / max)}
                    fill={area === r.name ? '#4ee5c6' : '#ffb520'}
                    opacity=".4"
                  />
                  <circle cx={cx} cy={cy} r="4" fill="#ffd55c" />
                </g>
              )
            })}
        </svg>
        <strong>{current ? current.name + ' · ' + money(current.value) : 'Select a sales area'}</strong>
        <small>Approximate area centres. Unmapped addresses stay in the table.</small>
      </div>
      <div className="stack">
        <BarList data={data.slice(0, 8).map((x) => [x.name, x.value])} />
        <Table
          headers="Area|Orders|Sales|Agents"
          rows={data.map((x) => [x.name, x.orders, money(x.value), [...x.agents].join(', ')])}
          actions={([name]) => <Button onClick={() => set(name)}>Select</Button>}
        />
      </div>
    </div>
  )
}
export function Analytics() {
  const { db, user } = useApp(),
    tabs =
      user.role === 'Inventory'
        ? ['Demand', 'Idle stock', 'Suppliers']
        : user.role === 'Sales'
          ? ['Territories']
          : ['Demand', 'Idle stock', 'Suppliers', 'Territories']
  const [tab, set] = useState(tabs[0]),
    [period, windowSize] = useState(30),
    [horizon, look] = useState(30)
  const rows = demand(db, dateKey(), period, horizon),
    idle = rows.filter((r) => r.stock && (r.idle == null || r.idle >= period)),
    stats = supplierStats(db)
  const deliveries = received(db).filter((d) => !records(db, 'rating').some((x) => x.po === d.id))
  return (
    <Desk
      title="Business insights"
      note="Based on recorded activity in the current branch."
      tabs={tabs}
      active={tab}
      onTab={set}
    >
      {['Demand', 'Idle stock'].includes(tab) && (
        <>
          <div className="op-filter">
            <Field
              title="Lookback in days"
              options={[7, 14, 30, 60, 90]}
              value={period}
              onChange={(e) => windowSize(+e.target.value)}
            />
            {tab === 'Demand' && (
              <Field
                title="Forecast days"
                value={horizon}
                options={[7, 14, 30, 60, 90]}
                onChange={(e) => look(+e.target.value)}
              />
            )}
          </div>
          <Metrics
            items={[
              ['Suggested units', total(rows, 'reorder')],
              ['On purchase order', total(rows, 'onOrder')],
              ['Idle stock value', money(total(idle, 'value'))],
            ]}
          />
        </>
      )}
      {tab === 'Demand' && (
        <>
          <p>Average daily sales × forecast days, plus minimum stock, less on-hand and incoming units.</p>
          <Table
            headers="Tyre|Sold|Forecast|Stock|Incoming|Reorder"
            rows={rows.map((x) => [x.name, x.sold, x.forecast, x.stock, x.onOrder, x.reorder])}
          />
        </>
      )}
      {tab === 'Idle stock' && (
        <Table
          headers="Tyre|Last sale|Idle days|Units|Cost"
          rows={idle
            .sort((a, b) => b.value - a.value)
            .map((x) => [x.name, x.last || 'No history', x.idle ?? 'Unknown', x.stock, money(x.value)])}
        />
      )}
      {tab === 'Suppliers' && (
        <>
          <div>
            {['Inventory', 'Manager'].includes(user.role) && (
              <Act
                op="Rate delivery"
                disabled={!deliveries.length}
                fields={[
                  select('po', 'Purchase receipt', deliveries, (x) => x.id + ' · ' + x.name),
                  num('rating', 'Quality score', 5, 1, 5),
                  note('Review'),
                ]}
              />
            )}
          </div>
          <Table
            headers="Supplier|Received POs|Mean unit cost|Late / dated|Units returned|Quality"
            rows={stats.map((x) => [x.name, x.count, money(x.cost), x.late, x.returns, x.rating])}
          />
        </>
      )}
      {tab === 'Territories' && <MapView data={territory(db)} />}
    </Desk>
  )
}
export function Routes() {
  const { db, run } = useApp(),
    agents = db.agents.filter((x) => x.active),
    [agent, set] = useState(agents[0]?.id),
    [start, depart] = useState('Colombo'),
    [edited, edit] = useState(null)
  const defaults = planRoute(db, agent, start)
  const ids =
    edited && edited.length === defaults.length && defaults.every((x) => edited.includes(x))
      ? edited
      : defaults
  function swap(i, j) {
    const a = ids.slice()
    ;[a[i], a[j]] = [a[j], a[i]]
    edit(a)
  }
  return (
    <Desk
      title="Route planning"
      note="Groups stops by nearest known area. Reorder for local road conditions. Saving updates the agent’s delivery list."
      actions={
        <a className="btn" href="#dispatch">
          Area deliveries
        </a>
      }
    >
      <div className="op-filter">
        <Picker
          title="Delivery agent"
          rows={agents}
          value={agent}
          set={(v) => {
            set(v)
            edit(null)
          }}
        />
        <Field
          title="Starting area"
          value={start}
          options={Object.keys(areas).sort()}
          onChange={(e) => {
            depart(e.target.value)
            edit(null)
          }}
        />
        <Button
          primary
          disabled={!ids.length}
          onClick={() => run({ type: 'operation', op: 'Save route', agent, ids, start }, 'Route assigned')}
        >
          Save route
        </Button>
      </div>
      <Table
        compact
        headers="Stop|Invoice|Area|Address|Customer"
        rows={ids.map((id, i) => {
          const d = db.docs.find((d) => d.id === id)
          return [i + 1, id, d.area, d.address, d.name]
        })}
        actions={([n]) => (
          <>
            <Button disabled={n === 1} onClick={() => swap(n - 1, n - 2)}>
              Earlier
            </Button>
            <Button disabled={n === ids.length} onClick={() => swap(n - 1, n)}>
              Later
            </Button>
          </>
        )}
      />
      <h2>Planned routes</h2>
      <Table
        headers="Date|Agent|Start|Stop order"
        rows={records(db, 'route').map((x) => [x.date, x.agent, x.start, x.ids.join(' · ')])}
      />
    </Desk>
  )
}
export function PeopleDesk() {
  const { db, user } = useApp(),
    [period, set] = useState(dateKey().slice(0, 7))
  const employees = records(db, 'employee'),
    payroll = records(db, 'payroll')
  return (
    <Desk
      title="Team & payroll"
      note="Monthly base plus recorded overtime and commissions. Leave and absence are recorded separately."
      actions={
        <>
          {user.role === 'Manager' && (
            <Act
              primary
              op="Add employee"
              fields={[
                ['name', 'Employee name'],
                ['department', 'Department'],
                num('salary', 'Monthly salary', undefined, 1),
                num('rate', 'Hourly overtime rate', 0),
              ]}
            />
          )}
          <Act
            op="Attendance"
            disabled={!employees.length}
            fields={[
              select('employee', 'Employee', employees),
              when('shift', 'Day'),
              ['status', 'Attendance', ['Present', 'Leave', 'Absent']],
              num('hours', 'Overtime hours', 0, 0, 24),
              num('commission', 'Commission earned', 0),
            ]}
          />
        </>
      }
    >
      <Field title="Payroll period" type="month" value={period} onChange={(e) => set(e.target.value)} />
      <Table
        headers="Employee|Department|Days|Leave|Base|Overtime|Commission|Gross pay"
        rows={employees.map((x) => {
          const p = payEstimate(db, x.id, period)
          return [
            x.id + ' · ' + x.name,
            x.department,
            p.days,
            p.leave,
            money(p.base),
            money(p.overtime),
            money(p.commission),
            money(p.net),
          ]
        })}
        actions={([name]) => {
          const employee = name.split(' · ')[0]
          return payroll.some((x) => x.employee === employee && x.period === period) ? (
            'Paid'
          ) : (
            <a href="#planning/payroll" className="btn">
              Review payroll
            </a>
          )
        }}
      />
      <h2>Time register</h2>
      <Table
        headers="Day|Employee|Attendance|Overtime hours|Commission"
        rows={records(db, 'attendance')
          .filter((x) => x.shift.startsWith(period))
          .map((x) => [x.shift, x.employee, x.status, x.hours, money(x.commission)])}
      />
      <h2>Payments</h2>
      <Table
        headers="Reference|Employee|Date|Period|Paid"
        rows={payroll.map((x) => [x.id, x.employee, x.date, x.period, money(x.net)])}
      />
    </Desk>
  )
}
export { inbox as pending } from '../review/office.js'
import { inbox as pending } from '../review/office.js'
import { Outcome } from '../review/Office'
const decisions = {
  slip: 'Review payslip',
  taxVersion: 'Approve tax rate',
  designDraft: 'Approve design',
  advanceReview: 'Review advance',
  multi: 'Review journal batch',
  clawback: 'Review commission recovery',
}
function ApproveItem({ x }) {
  const { run, db, user, show } = useApp()
  if (decisions[x.kind])
    return (
      <Act
        op={decisions[x.kind]}
        params={{ id: x.id }}
        info={
          <>
            <p>{describe(db, x)}</p>
            {x.lines?.map((line, i) => (
              <p key={i}>
                {line.side} · {line.account} · {line.centre} · {money(line.amount)}
              </p>
            ))}
          </>
        }
        fields={
          ['taxVersion', 'designDraft'].includes(x.kind)
            ? []
            : [['status', 'Decision', ['Approved', 'Rejected']]]
        }
      />
    )
  if (x.kind === 'approval')
    return user.id === x.user ? <span>Accounts review required</span> : decision(x.id)
  if (x.kind === 'count') return <CountDecision id={x.id} />
  if (x.kind === 'shift') return <Act op="Accept variance" params={{ id: x.id }} info={<p>{x.note}</p>} />
  if (x.kind === 'return')
    return <Button onClick={() => show(x.id, <ReturnReview id={x.id} />)}>Review return</Button>
  if (user.id === x.user) return <span>Different reviewer required</span>
  const type = { voucher: 'pettyReview', journal: 'reviewJournal' }[x.kind]
  const handle = (approve) =>
    show(
      'Review ' + x.id,
      <Form
        button={approve ? 'Approve' : 'Reject'}
        submit={(data) => run({ type, id: x.id, approve, reason: data.reason }, 'Decision recorded')}
      >
        <p>{describe(db, x)}</p>
        {!approve && <Field name="reason" title="Reason" required />}
      </Form>,
    )
  return (
    <>
      <Button onClick={() => handle(true)}>Approve</Button>
      <Button onClick={() => handle(false)}>Reject</Button>
    </>
  )
}
function describe(db, x) {
  if (decisions[x.kind])
    return [
      x.employee,
      x.period,
      x.tax,
      x.rate && x.rate + '%',
      x.from,
      x.to,
      x.name,
      x.design,
      x.mode,
      x.deposit,
      x.payout,
      x.agent,
      x.note,
      money(x.amount ?? x.net ?? 0),
      x.user,
    ]
      .filter(Boolean)
      .join(' · ')
  if (x.kind === 'approval') return approvalText(db, x)
  if (x.kind === 'return') {
    const delta = adjustment(
      db,
      x,
      db.products.find((p) => p.id === x.exchange),
    ).delta
    return x.doc + ' · ' + x.qty + ' × ' + x.label + ' · ' + x.reason + ' · net adjustment ' + money(delta)
  }
  if (x.kind === 'shift') return 'Cash variance ' + money(x.counted - x.expected) + ' · ' + x.note
  if (x.kind === 'count') return x.sku + ' · ' + x.place + ' · ' + x.expected + ' counted as ' + x.count
  return [x.payee || x.debit, x.credit || x.category, money(x.amount), x.note].join(' · ')
}
export function Approvals() {
  const { db, user } = useApp(),
    rows = pending(db, user)
  return (
    <Desk
      title="Approval centre"
      note="Review pending requests before posting. Posted entries appear in the activity log."
      actions={
        <a className="btn" href="#authorise">
          Spending limits
        </a>
      }
    >
      <Metrics
        items={[
          ['Waiting', rows.length],
          ['Stock & returns', rows.filter((r) => ['count', 'return'].includes(r.kind)).length],
          ['Finance', rows.filter((r) => ['journal', 'voucher', 'shift'].includes(r.kind)).length],
        ]}
      />
      {!rows.length && (
        <div className="row panel">
          <CheckCheck />
          All caught up
        </div>
      )}
      <Table
        headers="Record|Date|Type|Request"
        rows={rows.map((x) => [
          x.id,
          x.date,
          x.reason && x.kind === 'approval' ? x.reason : x.kind,
          describe(db, x),
        ])}
        actions={([id]) => <ApproveItem x={rows.find((r) => r.id === id)} />}
      />
    </Desk>
  )
}
const initial = (source) => ({
  source,
  columns: reportSources[source],
  from: '',
  to: '',
  filter: '',
  group: {
    Sales: 'Customer',
    Inventory: 'Brand',
    Expenses: 'Category',
    Purchases: 'Supplier',
    Returns: 'Status',
    'Agent earnings': 'Agent',
    'Workshop jobs': 'Service',
  }[source],
  metric: source === 'Inventory' ? 'Value' : 'Amount',
})
export function Builder() {
  const { db, show, run } = useApp(),
    [spec, set] = useState(initial('Sales'))
  const { source, filter, from, to, columns, group, metric } = spec,
    keys = reportSources[source]
  const edit = (v) => set({ ...spec, ...v })
  const rows = reportRows(db, source).filter(
    (r) =>
      (source === 'Inventory' || ((!from || r[0] >= from) && (!to || r[0] <= to))) &&
      r.join(' ').toLowerCase().includes(filter.trim().toLowerCase()),
  )
  const groups = new Map()
  for (const r of rows) {
    const k = r[keys.indexOf(group)] || 'Other'
    groups.set(k, (groups.get(k) || 0) + r[keys.indexOf(metric)])
  }
  return (
    <Desk
      title="Report builder"
      note="Choose columns and save a reusable view. The chart shows the ten largest groups."
      actions={
        <Button
          primary
          disabled={!columns.length}
          onClick={() =>
            show(
              'Save report',
              <Form
                submit={(data) =>
                  run({ ...spec, ...data, type: 'operation', op: 'Save report' }, 'Report saved')
                }
              >
                <Field name="name" title="Report name" required />
              </Form>,
            )
          }
        >
          Save report
        </Button>
      }
    >
      <div className="stack panel noprint">
        <div className="op-filter">
          <Field
            title="Dataset"
            value={source}
            options={Object.keys(reportSources)}
            onChange={(e) => set(initial(e.target.value))}
          />
          <Field
            title="Contains"
            type="search"
            value={filter}
            onChange={(e) => edit({ filter: e.target.value })}
          />
          {source !== 'Inventory' && (
            <>
              <Field
                title="From"
                value={from}
                type="date"
                max={to}
                onChange={(e) => edit({ from: e.target.value })}
              />
              <Field
                title="Through"
                type="date"
                min={from}
                value={to}
                onChange={(e) => edit({ to: e.target.value })}
              />
            </>
          )}
        </div>
        <div className="row wrap">
          {keys.map((k) => (
            <label key={k} className="row">
              <input
                type="checkbox"
                checked={columns.includes(k)}
                onChange={() =>
                  edit({ columns: columns.includes(k) ? columns.filter((c) => c !== k) : [...columns, k] })
                }
              />
              {k}
            </label>
          ))}
        </div>
        <div className="op-filter">
          <Field
            title="Chart by"
            value={group}
            options={keys.filter((k) => !['Value', 'Units', 'Amount', 'Balance'].includes(k))}
            onChange={(e) => edit({ group: e.target.value })}
          />
          <Field
            title="Measure"
            value={metric}
            options={keys.filter((k) => ['Value', 'Units', 'Amount', 'Balance'].includes(k))}
            onChange={(e) => edit({ metric: e.target.value })}
          />
        </div>
        <div className="row wrap">
          {records(db, 'report').map((x) => (
            <Button key={x.id} onClick={() => set(x)}>
              {x.name}
            </Button>
          ))}
        </div>
      </div>
      <h2>
        {source} · {metric} by {group}
      </h2>
      <BarList
        data={[...groups].sort((a, b) => b[1] - a[1]).slice(0, 10)}
        fmt={metric === 'Units' ? String : money}
      />
      {columns.length ? (
        <Table
          name={'HMTP-' + source}
          headers={columns}
          rows={rows.map((r) => columns.map((c) => r[keys.indexOf(c)]))}
        />
      ) : (
        <p>Select a column.</p>
      )}
    </Desk>
  )
}
