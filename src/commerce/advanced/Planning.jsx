import React, { useState, useEffect } from 'react'
import { moduleEnabled } from '../../domain/rules/entitlements.js'
import {
  Board,
  Entry,
  Act,
  Table,
  Metrics,
  records,
  dateKey,
  useApp,
  txt,
  money,
  supplier,
  note,
  num,
  when,
  Field,
  select,
} from './Board'
import { consolidated, entitled, currentTime, dueReports } from './planning'
import { demand, reportSources } from '../suite/management'
const pct = (x) => (x == null ? '—' : x.toFixed(2) + '%')
function Group() {
  const { db } = useApp(),
    [from, start] = useState(dateKey(-29)),
    [to, end] = useState(dateKey()),
    r = consolidated(db, from, to)
  return (
    <>
      <div className="row wrap">
        <Field title="From" type="date" value={from} max={to} onChange={(e) => start(e.target.value)} />
        <Field title="Through" type="date" min={from} value={to} onChange={(e) => end(e.target.value)} />
        <Entry
          op="Record invested capital"
          fields={[
            when('from', 'Effective from'),
            num('amount', 'Invested LKR', db.settings.capital),
            note('Evidence'),
          ]}
        />
      </div>
      {db.branchId && <p className="hint">Open head office to include all branches.</p>}
      {r.parts.some((p) => p.incomplete) && (
        <p className="hint">Historical costs are incomplete. Profit is provisional.</p>
      )}
      {from && to && to >= from ? (
        <>
          <Metrics
            items={[
              ['External sales', money(r.revenue)],
              ['Profit / loss', money(r.net)],
              ['Invested', money(r.capital)],
              ['ROI', pct(r.roi)],
            ]}
          />
          <Table
            headers="Branch|Sales|Profit|Capital|As of|ROI"
            rows={r.parts.map((b) => [
              b.name,
              money(b.revenue),
              money(b.net),
              money(b.capital),
              b.from,
              pct(b.capital ? (100 * b.net) / b.capital : null),
            ])}
          />
          <p>Internal dispatches excluded from sales · {money(r.internal)}</p>
        </>
      ) : (
        <p>Check report dates.</p>
      )}
      <Table
        headers="Effective from|Capital|Recorded by|Reason"
        rows={records(db, 'capital').map((x) => [x.from, money(x.amount), x.user, x.note])}
      />
    </>
  )
}
export function useScheduledReports() {
  const { db, user, run } = useApp()
  useEffect(() => {
    if (user.role !== 'Manager' || !moduleEnabled(db, 'scheduled-reports') || !records(db, 'schedule').some((r) => r.active)) return
    function tick() {
      if (
        !document.querySelector('[role="dialog"],dialog[open]') &&
        dueReports(db, dateKey(), currentTime()).length
      )
        run({ type: 'operation', op: 'Run due reports' }, 'Scheduled reports processed')
    }
    const t = setInterval(tick, 30000)
    return () => clearInterval(t)
  }, [db, user.role, run])
}
function Reports() {
  const { db, user } = useApp(),
    manager = user.role === 'Manager',
    staff = records(db, 'staff'),
    available = staff.filter((x) => entitled(db, { recipient: x.id, branch: db.branchId || 'HQ' })),
    name = (id) => staff.find((x) => x.id === id)?.login || id
  if (!moduleEnabled(db, 'scheduled-reports')) return <p>Scheduled reports are disabled at this branch. Existing schedules are retained; report delivery is blocked.</p>
  return (
    <>
      {manager && (
        <>
          <div className="row wrap">
            <Entry
              op="Schedule report"
              disabled={!available.length}
              fields={[
                ['source', 'Source', Object.keys(reportSources)],
                select('recipient', 'Accounts recipient', available, (x) => x.login),
                when('due', 'First run'),
                ['time', 'Colombo time', 'time', currentTime()],
                ['frequency', 'Repeat', ['Once', 'Daily', 'Weekly']],
              ]}
            />
            <Act op="Run due reports" />
          </div>
          {!available.length && <p>An eligible Accounts login is required. See Settings → Users & access.</p>}
          <Table
            headers="ID|Report|Recipient|Frequency|Next run"
            rows={records(db, 'schedule').map((x) => [
              x.id,
              x.source,
              name(x.recipient),
              x.frequency,
              x.active ? x.due + ' ' + x.time : 'Stopped',
            ])}
            actions={([id, , , , state]) => state !== 'Stopped' && <Act op="Pause report" params={{ id }} />}
          />
        </>
      )}
      <h3>Report inbox</h3>
      {records(db, 'reportRun')
        .filter((r) => manager || (name(r.recipient) === user.id && entitled(db, r)))
        .map((r) => (
          <details className="panel" key={r.id}>
            <summary>
              {r.source} · {name(r.recipient)} · {r.date} · {r.status}
            </summary>
            {entitled(db, r) && r.status === 'Ready' ? (
              <Table headers={reportSources[r.source]} rows={r.data} name={r.id} />
            ) : (
              <p>Delivery blocked. Check access.</p>
            )}
          </details>
        ))}
    </>
  )
}
function Plans() {
  const { db } = useApp(),
    products = demand(db, dateKey())
  if (!moduleEnabled(db, 'supply-planning')) return <p>Supply scenario planning is disabled at this branch. Existing scenarios are retained.</p>
  return (
    <>
      <Table
        headers="SKU|Tyre|Sold in 30 days|On hand|Inbound"
        rows={products.map((p) => [p.id, p.name, p.sold, p.stock, p.onOrder])}
        actions={([sku, , sold]) => (
          <Act
            op="Save supply scenario"
            params={{ sku }}
            fields={[
              txt('name', 'Scenario name'),
              supplier(db),
              num('units', 'Expected units in 30 days', Math.max(0, sold)),
              num('lead', 'Lead time (days)', 7, 1),
              num('variance', 'Demand uplift %', 10),
              num('minimum', 'Minimum order', 1, 1),
              num('buffer', 'Safety stock', 2),
            ]}
          />
        )}
      />
      <h3>Compare scenarios</h3>
      <Table
        headers="Plan|SKU|Supplier|Lead|Uplift|Buffer|Available incl. inbound|Trigger|Order by|Buy now"
        rows={records(db, 'scenario').map((r) => [
          r.name,
          r.sku,
          r.supplier,
          r.lead,
          r.variance + '%',
          r.buffer,
          r.available,
          r.reorder,
          r.due,
          r.qty,
        ])}
      />
    </>
  )
}
function Slips() {
  return (
    <div className="stack">
      <a className="btn gold" href="#payroll">
        Open HR & payroll
      </a>
      <LegacySlips />
    </div>
  )
}
function LegacySlips() {
  const { db, user, show } = useApp(),
    employees = records(db, 'employee').filter((p) => !p.code),
    manager = user.role === 'Manager',
    slips = records(db, 'slip').filter((r) => !r.base.hr)
  return (
    <>
      <Entry
        op="Prepare payslip"
        disabled={!employees.length}
        fields={[
          select('employee', 'Employee', employees),
          ['period', 'Pay month', 'month', dateKey().slice(0, 7)],
          num('additions', 'Additions', 0),
          num('deductions', 'Deductions', 0),
          note('Adjustment breakdown or review notes'),
        ]}
      />
      <Table
        headers="Slip|Employee|Period|Gross|Additions|Deductions|Net|Status"
        rows={slips.map((r) => [
          r.id,
          employees.find((x) => x.id === r.employee)?.name,
          r.period,
          money(r.base.net),
          money(r.additions),
          money(r.deductions),
          money(r.net),
          r.status,
        ])}
        actions={([id, name]) => {
          const r = slips.find((r) => r.id === id)
          return (
            <>
              <button
                className="btn"
                onClick={() =>
                  show(
                    'Individual payslip',
                    <div className="stack">
                      <h2>
                        {name} · {r.period}
                      </h2>
                      <small>
                        {db.settings.name} · {id} · {r.status}
                      </small>
                      <p>
                        Present {r.base.days} days · Leave {r.base.leave} days
                      </p>
                      {[
                        ['Base', r.base.base],
                        ['Overtime', r.base.overtime],
                        ['Commission', r.base.commission],
                        ['Additions', r.additions],
                        ['Deductions', -r.deductions],
                      ].map(([k, v]) => (
                        <div className="between" key={k}>
                          {k}
                          <b>{money(v)}</b>
                        </div>
                      ))}
                      <h3>Net pay · {money(r.net)}</h3>
                      <p>{r.note}</p>
                      <small>
                        Prepared by {r.user} · Reviewed by {r.reviewedBy || 'Pending'} ·{' '}
                        {r.payout || 'Unpaid'}
                      </small>
                      <button className="btn" onClick={() => window.print()}>
                        Print
                      </button>
                    </div>,
                  )
                }
              >
                View slip
              </button>
              {manager && r.status === 'Pending' && r.user !== user.id && (
                <Act
                  op="Review payslip"
                  params={{ id }}
                  fields={[['status', 'Decision', ['Approved', 'Rejected']]]}
                />
              )}
              {manager && r.status === 'Approved' && (
                <Act
                  op="Pay salary"
                  params={{ employee: r.employee, period: r.period, slip: id }}
                  info={
                    <p>
                      Post {money(r.net)} to bank expenses for {name}?
                    </p>
                  }
                />
              )}
            </>
          )
        }}
      />
    </>
  )
}
export function Planning() {
  return (
    <Board
      initial={location.hash === '#planning/payroll' ? 'Payroll review' : ''}
      title="Management planning"
      subtitle="Compare branch results and plan the next operating cycle."
      panels={[
        [
          'Group results',
          'Use the capital effective on the closing date. Record changes at each branch.',
          Group,
          [],
        ],
        [
          'Reports',
          'A manager session checks for due reports every 30 seconds. Local inbox snapshots cover the last 30 days or current inventory.',
          Reports,
          ['Accounts'],
        ],
        [
          'Supply plans',
          'Compare lead times using the same demand. Dates assume open purchase orders arrive in time.',
          Plans,
          ['Inventory'],
        ],
        [
          'Payroll review',
          'Accounts prepares the slip. A different manager reviews before payment. Updated attendance requires a fresh slip.',
          Slips,
          ['Accounts'],
        ],
      ]}
    />
  )
}
