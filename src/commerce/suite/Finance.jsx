import AssetControls from '../advanced/AssetControls'
import React, { useState } from 'react'
import {
  Desk,
  Act,
  Metrics,
  Table,
  BarList,
  Field,
  Button,
  useApp,
  money,
  dateKey,
  num,
  note,
  when,
  records,
} from './kit'
import {
  canReviewRequest,
  sheet,
  policies,
  openAccounts,
  forecast,
  payables,
  contribution,
  costCentres,
} from './finance'
import { total } from './core'
export function decision(id) {
  return (
    <>
      <Act
        op="Review request"
        params={{ id, approve: true }}
        info={<p>Approve and post this request now?</p>}
      >
        Approve
      </Act>
      <Act op="Review request" params={{ id, approve: false }}>
        Reject
      </Act>
    </>
  )
}
export function approvalText(db, x) {
  const a = x.action
  if (x.margin) {
    const m = x.margin
    const percent = (net, cost) => (net ? (((net - cost) * 100) / net).toFixed(2) + '%' : 'No net revenue')
    return [
      a.op || a.type,
      db.customers.find((p) => p.id === m.party)?.name || m.party,
      'Net ' + money(m.net),
      'FIFO cost ' + money(m.cost),
      'Margin ' + percent(m.net, m.cost),
      'Floor ' + m.floor + '%',
      'Invoice ' + money(m.total),
      a.payments
        ? Object.entries(a.payments)
            .filter(([, v]) => Number(v) > 0)
            .map(([k, v]) => k + ' ' + money(v))
            .join(', ')
        : a.method,
      ...m.lines.map(
        (l) =>
          l.qty +
          ' × ' +
          l.sku +
          ' (' +
          percent(l.net, l.cost) +
          ')' +
          (l.serials.length ? ' · ' + l.serials.join(', ') : ''),
      ),
    ].join(' · ')
  }
  if (a.type === 'entry') return [a.category, a.note, money(a.amount), a.method].join(' · ')
  if (a.type === 'order') {
    const d = db.docs.find((d) => d.id === a.id)
    return [d.id, d.name, money(d.total)].join(' · ')
  }
  if (a.op === 'Issue revision')
    return [a.id, a.qty + ' × ' + a.sku + ' at ' + money(a.price), a.note].join(' · ')
  if (a.type === 'offer') return a.id + ' · ' + money(a.price) + ' per tyre'
  return [
    a.type,
    db.customers.find((p) => p.id === a.party)?.name,
    a.method,
    ...a.lines.map((l) => l.qty + ' × ' + l.id + ' at ' + money(l.price)),
  ].join(' · ')
}
export function Limits() {
  const { db, user } = useApp(),
    p = policies(db),
    manager = user.role === 'Manager',
    rows = records(db, 'approval').filter(
      (r) => manager || r.user === user.id || canReviewRequest(user, r, db, dateKey()) || r.reviewedBy === user.id,
    )
  return (
    <Desk
      title="Spending limits"
      note="Low-margin sales require a second reviewer. Accounts reviews manager requests here. No stock or money moves until approval."
      actions={
        manager && (
          <>
            <Act
              op="Department limit"
              fields={[
                ['department', 'Department', costCentres],
                num('limit', 'Expense threshold', p.expense),
              ]}
            />
            <Act
              primary
              op="Set limits"
              fields={[
                num('expense', 'Expense threshold', p.expense),
                num('margin', 'Minimum line margin after discounts (%) · 0 disables', p.margin, 0, 99),
                num('purchase', 'PO threshold · 0 disables', p.purchase),
                num('terms', 'Default supplier credit days', p.terms, 0, 365),
              ]}
            />
          </>
        )
      }
    >
      <Metrics
        items={[
          ['Awaiting review', rows.filter((x) => x.status === 'Pending').length],
          ['Expense limit', money(p.expense)],
          ['Margin floor', p.margin + '%'],
          ['Purchase limit', p.purchase ? money(p.purchase) : 'Off'],
        ]}
      />
      <Table
        headers="Request|Day|Operator|Type|Details|Status|Posted"
        rows={rows.map((x) => [x.id, x.date, x.user, x.reason, approvalText(db, x), x.status, x.ref || '—'])}
        actions={([id]) =>
          canReviewRequest(
            user,
            rows.find((r) => r.id === id), db, dateKey(),
          ) && decision(id)
        }
      />
      <h2>Department thresholds</h2>
      <Table
        compact
        headers="Department|Limit"
        rows={costCentres.map((k) => [k, money(p.limits?.[k] ?? p.expense)])}
      />
    </Desk>
  )
}
export function Financials() {
  const { db, user, show } = useApp(),
    manager = user.role === 'Manager'
  const tabs = [
    'Balance sheet',
    'Payable ageing',
    'Credit & debit notes',
    'Fixed assets',
    'Budgets',
    'Cash forecast',
    'Gross margin',
    'Year end',
  ]
  const [tab, set] = useState(tabs[0]),
    [asOf, cut] = useState(dateKey()),
    [period, month] = useState(dateKey().slice(0, 7)),
    [by, group] = useState('Brand')
  const { grouped, totals } = sheet(db, asOf),
    ap = payables(db, dateKey()),
    assets = records(db, 'asset'),
    entries = records(db, 'depreciation')
  const budget = costCentres.map((key) => {
    const planned = records(db, 'budget').find((r) => r.category === key && r.period === period)?.amount || 0
    const actual = -total(
      db.cash.filter(
        (c) =>
          c.date.startsWith(period) &&
          c.category === 'Expense' &&
          (costCentres.includes(c.note) ? c.note : 'Other') === key,
      ),
      'amount',
    )
    return { key, planned, actual }
  })
  const margins = tab === 'Gross margin' ? contribution(db, by) : []
  return (
    <Desk
      title="Financial planning"
      note="Whole LKR · sample books. Enter opening balances before relying on the financial position."
      tabs={tabs}
      active={tab}
      onTab={set}
    >
      {tab === tabs[0] && (
        <>
          <div className="op-filter">
            <Field
              title="As of"
              type="date"
              value={asOf}
              max={dateKey()}
              onChange={(e) => cut(e.target.value)}
            />
            {manager && (
              <Act
                op="Opening balance"
                primary
                fields={[
                  when('asOf', 'Balance date', asOf),
                  ['debit', 'Debit', openAccounts],
                  ['credit', 'Credit', openAccounts, 'Owner equity'],
                  num('amount', 'Amount', undefined, 1),
                  note('Opening reference'),
                ]}
              />
            )}
          </div>
          <Metrics items={Object.entries(totals).map(([k, v]) => [k, money(v)])} />
          <p>
            Assets less liabilities and equity · {money(totals.Assets - totals.Liabilities - totals.Equity)}
          </p>
          <Table
            headers="Group|Account|Balance"
            rows={Object.entries(grouped).flatMap(([k, rows]) =>
              rows.map(([name, value]) => [k, name, money(value)]),
            )}
          />
          <h2>Opening entries</h2>
          <Table
            headers="Date|Debit|Credit|Amount|Reference"
            rows={records(db, 'opening').map((x) => [x.asOf, x.debit, x.credit, money(x.amount), x.note])}
          />
        </>
      )}
      {tab === tabs[1] && (
        <>
          <p>Ageing runs from receipt plus the supplier terms in Spending limits.</p>
          <BarList
            data={['Current', '1–30', '31–60', '61–90', '91+'].map((k) => [
              k,
              total(
                ap.filter((r) => r.band === k),
                'amount',
              ),
            ])}
          />
          <Table
            headers="PO|Supplier|Due|Days overdue|Payable"
            rows={ap.map((r) => [r.id, r.name, r.due, Math.max(0, r.late), money(r.amount)])}
          />
        </>
      )}
      {tab === tabs[2] && (
        <>
          <div className="row wrap">
            <a className="btn" href="#supLedger">
              Supplier returns
            </a>
            {manager && (
              <a className="btn" href="#returns">
                Customer returns
              </a>
            )}
          </div>
          <Table
            headers="Note|Date|Document|Reason|Total|Applied to balance"
            rows={[
              ...db.returns
                .filter((r) => r.status === 'Approved' && r.delta < 0)
                .map((r) => [
                  'CN-' + r.id,
                  r.resolved,
                  r.doc,
                  r.reason,
                  money(-r.delta),
                  money(r.credit || 0),
                ]),
              ...records(db, 'supplierReturn').map((r) => [
                'DN-' + r.id,
                r.date,
                r.ref,
                r.reason,
                money(r.amount),
                money(r.amount),
              ]),
            ]}
          />
        </>
      )}
      {tab === tabs[3] && (
        <>
          <div>
            <Act
              op="Register asset"
              primary
              info={
                <p>
                  Posts purchase cost against the bank. Depreciate once per month using straight-line
                  depreciation.
                </p>
              }
              fields={[
                ['name', 'Asset'],
                ['category', 'Class', ['Vehicle', 'Equipment', 'Furniture', 'Other']],
                num('value', 'Purchase price', undefined, 1),
                num('residual', 'Residual value', 0),
                num('months', 'Useful life in months', 60, 1, 600),
              ]}
            />
          </div>
          <Table
            headers="ID|Asset|Class|Acquired|Cost|Depreciation|Carrying value|Custody|Verification|Status"
            rows={assets.map((x) => {
              const n = total(
                entries.filter((e) => e.asset === x.id),
                'amount',
              )
              return [x.id,(x.tag?x.tag+' · ':'')+x.name,x.category,x.date,money(x.value),money(n),money(x.disposed?0:x.value-n),[x.custodian,x.location].filter(Boolean).join(' · ')||'Unassigned',x.verification||'Unverified',x.disposed?'Disposed':'Active']
            })}
            actions={([id]) => (
              <Act
                op="Depreciate"
                params={{ id }}
                disabled={assets.find(x=>x.id===id)?.disposed||records(db,'assetDisposal').some(x=>x.asset===id&&['Pending','Approved'].includes(x.status))||entries.some((x) => x.asset === id && x.period === dateKey().slice(0, 7))}
              />
            )}
          />
        </>
      )}
      {tab === tabs[3] && <AssetControls />}
      {tab === tabs[4] && (
        <>
          <div className="op-filter">
            <Field title="Month" type="month" value={period} onChange={(e) => month(e.target.value)} />
            <Act
              op="Set budget"
              primary
              fields={[
                ['month', 'Month', 'month', period],
                ['category', 'Department', costCentres],
                num('amount', 'Budget'),
              ]}
            />
          </div>
          <Metrics
            items={[
              ['Budget', money(total(budget, 'planned'))],
              ['Cash expenses', money(total(budget, 'actual'))],
              ['Remaining', money(total(budget, (r) => r.planned - r.actual))],
            ]}
          />
          <Table
            headers="Category|Budget|Actual|Remaining"
            rows={budget.map((x) => [x.key, money(x.planned), money(x.actual), money(x.planned - x.actual)])}
          />
        </>
      )}
      {tab === tabs[5] && (
        <>
          <div className="between wrap">
            <p>
              Assumes all due and overdue invoices settle by each horizon. Undated sales are due immediately.
            </p>
            <Act
              op="Plan cash flow"
              primary
              fields={[
                when('due', 'Due date'),
                ['direction', 'Direction', ['In', 'Out']],
                num('amount', 'Amount', undefined, 1),
                note('Description'),
              ]}
            />
          </div>
          <Table
            compact
            headers="Horizon|Expected receipts|Supplier payments|Extra planned|Closing cash"
            rows={[7, 30, 90].map((n) => {
              const f = forecast(db, dateKey(), n)
              return [n + ' days', money(f.incoming), money(f.outgoing), money(f.scheduled), money(f.balance)]
            })}
          />
          <Table
            headers="Date|Description|Signed amount"
            rows={records(db, 'planned').map((r) => [r.due, r.note, money(r.amount)])}
          />
        </>
      )}
      {tab === tabs[6] && (
        <>
          <Field
            title="Group completed sales by"
            options={['Brand', 'Size', 'Product', 'Batch', 'Customer', 'Agent']}
            value={by}
            onChange={(e) => group(e.target.value)}
          />
          <p>Merchandise excluding tax and delivery, adjusted for returns.</p>
          <BarList data={margins.slice(0, 6).map((x) => [x.name, x.gross])} />
          <Table
            headers={[by, 'Units', 'Net revenue', 'Cost', 'Gross profit', 'Margin']}
            rows={margins.map((x) => [
              x.name,
              x.units,
              money(x.net),
              money(x.cost),
              money(x.gross),
              x.net ? ((100 * x.gross) / x.net).toFixed(1) + '%' : '—',
            ])}
          />
        </>
      )}
      {tab === tabs[7] && (
        <>
          <div className="between wrap">
            <p>
              Post adjustments in Accounting first. Closing locks previous dates and preserves cumulative
              balances.
            </p>
            {manager && (
              <Act
                op="Close year"
                primary
                fields={[
                  when('through', 'Year end', dateKey(-1), { max: dateKey(-1) }),
                  note('Review reference'),
                ]}
                info={<p>Closed years stay locked in this browser.</p>}
              />
            )}
          </div>
          <Table
            headers="Snapshot|Through|Assets|Liabilities|Equity|Review"
            rows={records(db, 'close').map((x) => [
              x.id,
              x.through,
              money(x.Assets),
              money(x.Liabilities),
              money(x.Equity),
              x.note,
            ])}
            actions={([id]) => (
              <Button
                onClick={() =>
                  show(
                    'Carried balances',
                    <Table
                      compact
                      headers="Account|Balance"
                      rows={Object.values(records(db, 'close').find((x) => x.id === id).balances)
                        .flat()
                        .map(([k, v]) => [k, money(v)])}
                    />,
                  )
                }
              >
                View balances
              </Button>
            )}
          />
        </>
      )}
    </Desk>
  )
}
