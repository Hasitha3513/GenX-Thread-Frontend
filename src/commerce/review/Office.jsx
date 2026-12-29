import React, { useState } from 'react'
import {
  useApp,
  Act,
  Entry,
  Table,
  Inputs,
  Field,
  txt,
  num,
  when,
  select,
  note,
  records,
  money,
  dateKey,
  Actions,
  csv,
} from '../advanced/Board'
import { showDoc } from '../Documents'
import { journalAccounts } from '../books.js'
import { earnings } from '../performance.js'
import {
  backupText,
  inspectBackup,
  scopePreview,
  scenario,
  ownerReport,
  closeList,
  chart,
  dayEnd,
} from './office.js'
import { workspaceKey } from '../../seasons/storefront.js'
const options = (xs, label = 'All') => [['', label], ...xs.map((x) => [x.id, x.name || x.id])]
export function Adjustments() {
  const { db } = useApp(),
    deps = records(db, 'deposit')
  return (
    <>
      <Actions>
        <Entry
          op="Request advance adjustment"
          params={{ mode: 'Reverse' }}
          fields={[
            select(
              'id',
              'Allocation',
              records(db, 'allocation').filter((x) => x.amount > 0 && !x.reversed),
              (x) => x.id + ' · ' + x.doc + ' · ' + money(x.amount),
            ),
            note(),
          ]}
        >
          Reverse allocation
        </Entry>
        <Act
          op="Request advance adjustment"
          params={{ mode: 'Refund' }}
          fields={[
            select(
              'id',
              'Available advance',
              deps.filter((x) => x.left),
              (x) => x.id + ' · ' + x.party + ' · ' + money(x.left),
            ),
            num('amount', 'Refund', undefined, 1),
            note(),
          ]}
        >
          Refund advance
        </Act>
        <a className="btn" href="#approvals">
          Approval centre
        </a>
      </Actions>
      <Table
        headers="Request|Advance|Action|Amount|Status|Reviewed by"
        rows={records(db, 'advanceReview').map((x) => [
          x.id,
          x.deposit,
          x.mode,
          money(x.amount),
          x.status,
          x.reviewedBy,
        ])}
      />
      <h3>Cheque recovery</h3>
      <Table
        headers="Cheque|Invoice|Bank|Number|Status|Amount"
        rows={db.cheques
          .filter((c) => ['Bounced', 'Withdrawn'].includes(c.status))
          .map((c) => [c.id, c.doc, c.bank, c.code, c.status, money(c.amount)])}
        actions={([id]) => (
          <Act
            op="Cheque follow-up"
            params={{ id }}
            fields={[
              ['method', 'Action', ['Promise', 'Cash', 'Cheque', 'Bank transfer']],
              when('promise', 'Promise or cheque date'),
              num('amount', 'Receipt or replacement', 0),
              txt('bank', 'Replacement bank', true),
              txt('chequeNo', 'Replacement number', true),
              num('fee', 'New bank charges', 0),
              note('Collection notes'),
            ]}
          />
        )}
      />
      <Table
        headers="Original|Invoice|Promise|Action|Replacement|Amount|Fees|Notes"
        rows={records(db, 'collectionCase').map((x) => [
          x.original,
          x.doc,
          x.promise,
          x.method,
          x.replacement,
          money(x.amount || 0),
          money(x.fee),
          x.note,
        ])}
      />
    </>
  )
}
export function Closing() {
  const { db } = useApp(),
    [day, set] = useState(dateKey())
  return (
    <>
      <Actions>
        <Field
          title="Through"
          type="date"
          max={dateKey()}
          value={day}
          onChange={(e) => set(e.target.value || dateKey())}
        />
        <Entry op="Add bank account" fields={[txt('name', 'Account alias')]} />
        <a className="btn" href="#banking">
          Import statements
        </a>
      </Actions>
      <p>
        Net recorded movements through this date. Cash in transit stays with the courier until handover.
        Matched receipts use their statement account.
      </p>
      <Table
        headers="Location|Expected|Actual|Difference|Notes"
        rows={dayEnd(db, day).map((x) => [
          x.name,
          money(x.expected),
          x.check ? money(x.check.actual) : '—',
          x.check ? money(x.check.actual - x.expected) : '—',
          x.check?.note,
        ])}
        actions={([name]) => (
          <Act
            op="Reconcile day end"
            params={{ name, through: day, expected: dayEnd(db, day).find((x) => x.name === name).expected }}
            fields={[num('actual', 'Counted amount', undefined, -1e10), note('Evidence or variance reason')]}
          />
        )}
      />
      <h3>Before closing</h3>
      <Table
        headers="Check|Count|References"
        rows={closeList(db, day).map(([k, x]) => [k, x.length, x.map((t) => t.id).join(', ') || 'Clear'])}
      />
    </>
  )
}
export function Journals() {
  const { db, user } = useApp()
  const list = chart(db),
    code = (k) => list.find((x) => x.name === k).code
  return (
    <>
      <Actions>
        <Entry
          op="Submit journal batch"
          info={
            <p>
              Enter one line per posting. Use D or C, manual account code, LKR and cost centre. Example <br />
              D,{code('Operating expenses')},500,Workshop
              <br />
              C,{code('Accrued expenses')},500,Office
            </p>
          }
          fields={[when('posting', 'Posting date'), csv('lines', 'Journal lines'), note('Narration')]}
        />
        <a href="#approvals" className="btn">
          Approval centre
        </a>
      </Actions>
      <Table
        headers="Batch|Date|Narration|Debits|Status|Reversed"
        rows={records(db, 'multi').map((x) => [
          x.id,
          x.posting,
          x.note,
          money(x.amount),
          x.status,
          x.reversal,
        ])}
        actions={([id, , , , status, rev]) =>
          user.role === 'Manager' &&
          status === 'Approved' &&
          !rev && (
            <Act
              op="Reverse journal batch"
              params={{ id }}
              fields={[when('posting', 'Reverse on'), note()]}
            />
          )
        }
      />
      <Table
        headers="Code|Parent group|Account|Posting"
        rows={list.map((x) => [
          x.code,
          x.group,
          x.name,
          journalAccounts.includes(x.name) ? 'Manual' : 'System',
        ])}
        actions={([code, group, name]) => (
          <Act
            op="Set account code"
            params={{ name }}
            fields={[
              ['code', 'Code', 'text', code],
              ['group', 'Parent group', 'text', group],
            ]}
          />
        )}
      />
    </>
  )
}
export function Simulator() {
  const { db } = useApp(),
    [a, set] = useState({
      Product: 10000,
      Service: 0,
      Delivery: 0,
      exempt: '',
      day: dateKey(),
      rate: 10,
      tax: 'VAT',
    })
  const rows = scenario(db, a)
  return (
    <>
      <div className="panel form" onChange={(e) => set({ ...a, [e.target.name]: e.target.value })}>
        <Inputs
          fields={[
            ...['Product', 'Service', 'Delivery'].map((k) => num(k, k, a[k])),
            when('day', 'Invoice date', a.day),
            ['tax', 'Simulate rule', db.taxes.filter((x) => !x.legacy).map((x) => [x.id, x.name]), a.tax],
            num('rate', 'Proposed rate %', a.rate, 0, 100, 0.01),
            ['exempt', 'Exempt line', [['', 'None'], 'Product', 'Service', 'Delivery']],
          ]}
        />
      </div>
      <Table
        headers="Line|Base|Current tax|Trial tax|Current levy|Trial levy|Trial total"
        rows={[
          ...rows.map(([key, b, c]) => [
            key,
            money(b.base),
            money(b.tax),
            money(c.tax),
            money(b.levy),
            money(c.levy),
            money(c.grand),
          ]),
          [
            'All',
            ...[
              ['base', 1],
              ['tax', 1],
              ['tax', 2],
              ['levy', 1],
              ['levy', 2],
              ['grand', 2],
            ].map(([k, i]) => money(rows.reduce((s, r) => s + r[i][k], 0))),
          ],
        ]}
      />
      <h3>Rate changes</h3>
      <Table
        headers="Date|Rule|Rate|Period|Author|Decision|Reviewer"
        rows={db.ops
          .filter((x) => ['taxEdit', 'taxVersion'].includes(x.kind))
          .map((x) => [
            x.date,
            x.rule.name,
            x.rule.rate + '%',
            x.from ? x.from + ' – ' + x.to : 'Base settings',
            x.user,
            x.status,
            x.reviewedBy || '—',
          ])}
      />
    </>
  )
}
export function Incentives() {
  const { db } = useApp()
  return (
    <>
      <Actions>
        <Entry
          op="Link payroll agent"
          fields={[
            select('agent', 'Agent', db.agents),
            select('employee', 'Employee', records(db, 'employee')),
          ]}
        />
      </Actions>
      <Table
        headers="Payout|Agent|Period|Paid|Current balance"
        rows={db.payouts.map((x) => [
          x.id,
          x.agent,
          x.month,
          money(x.amount),
          money(earnings(db, x.agent, x.month).balance),
        ])}
        actions={([id]) => <Act op="Request commission recovery" params={{ id }} fields={[note()]} />}
      />
      <Table
        headers="Payout|Agent|Next period|Recover|Status"
        rows={records(db, 'clawback').map((x) => [x.payout, x.agent, x.period, money(x.amount), x.status])}
      />
      <Table
        headers="Agent|Employee|Commission check"
        rows={records(db, 'payLink').map((x) => [
          x.agent,
          x.employee,
          records(db, 'attendance').some(
            (a) =>
              a.employee === x.employee &&
              a.commission &&
              db.payouts.some((p) => p.agent === x.agent && a.shift.startsWith(p.month)),
          )
            ? 'Review duplicate'
            : 'Linked · duplicate checks on',
        ])}
      />
    </>
  )
}
export function Permissions() {
  const { root, db } = useApp(),
    [a, set] = useState({
      branch: db.branchId || 'HQ',
      role: 'Accounts',
      page: 'financials',
      amount: 0,
      department: 'Other',
    })
  const s = scopePreview(db, a)
  return (
    <>
      <div className="form panel" onChange={(e) => set({ ...a, [e.target.name]: e.target.value })}>
        <Inputs
          fields={[
            ['role', 'Role', ['Accounts', 'Sales', 'Inventory', 'Manager', 'Agent']],
            [
              'branch',
              'Branch',
              [['HQ', 'Head office'], ...(root.branches || []).map((x) => [x.branchId, x.branchName])],
              a.branch,
            ],
            [
              'page',
              'Module',
              ['financials', 'purchases', 'sales', 'inventory', 'payroll', 'ledgers', 'approvals'],
            ],
            [
              'department',
              'Expense category',
              ['Other', 'Salaries', 'Transport', 'Rent', 'Operations', 'Maintenance', 'Utilities'],
            ],
            num('amount', 'Proposed spend', 0),
          ]}
        />
      </div>
      <p className="hint" aria-live="polite">
        {s.allowed ? 'Module visible' : 'Access denied'} ·{' '}
        {s.exportable ? 'Current branch report scope' : 'No export'} ·{' '}
        {s.review ? 'Above approval limit' : 'Within preview scope'} · {money(s.limit || 0)}
      </p>
    </>
  )
}
function save(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function Rescue() {
  const [error, set] = useState('')
  return (
    <>
      <button
        className="btn"
        onClick={() => {
          try {
            const raw = localStorage.getItem(workspaceKey)
            if (!raw) throw Error()
            save(raw, 'HMTP-raw-recovery.json')
          } catch {
            set('Saved data is unavailable in this browser.')
          }
        }}
      >
        Export original browser data
      </button>
      <p role="status">{error}</p>
    </>
  )
}
export function Backups() {
  const { root } = useApp(),
    raw = backupText(root),
    [result, set] = useState(null),
    [error, warn] = useState('')
  const headers = 'Branch|Invoices|Units|Inventory value|Outstanding|Cash|Serials|Pending'
  let current
  try {
    current = inspectBackup(raw)
  } catch (e) {
    current = []
  }
  return (
    <>
      <p>
        {(new Blob([raw]).size / 1048576).toFixed(2)} MB · Includes customer details, photos and all branches.
        Store the copy privately.
      </p>
      <Actions>
        <button className="btn gold" onClick={() => save(raw, 'HMTP-backup-' + dateKey() + '.json')}>
          Export all branches
        </button>
        <Field title="Dry run only">
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files[0]
              set(null)
              warn('')
              if (!f) return
              try {
                if (f.size > 16000000) throw Error('File too large')
                set(inspectBackup(await f.text()))
              } catch (x) {
                warn('Cannot read backup. ' + x.message)
              }
            }}
          />
        </Field>
      </Actions>
      <p role="status">{error || 'Local browser data remains unchanged.'}</p>
      <h3>Current</h3>
      <Table headers={headers} rows={current} />
      {result && (
        <>
          <h3>Isolated restore preview</h3>
          <Table headers={headers} rows={result} />
          <p>
            {JSON.stringify(result) === JSON.stringify(current)
              ? 'Control totals match'
              : 'Review differences before restoring.'}
          </p>
        </>
      )}
    </>
  )
}
export function Outcome({ from, to }) {
  const { db, show } = useApp(),
    [filters, set] = useState({})
  const { current: c, previous: p } = ownerReport(db, { from, to, ...filters })
  return (
    <section className="panel stack">
      <h2>Order outcomes · {db.branchName || 'Head office'}</h2>
      <div className="form" onChange={(e) => set({ ...filters, [e.target.name]: e.target.value })}>
        <Inputs
          fields={[
            ['sku', 'SKU', options(db.products.map((x) => ({ id: x.id, name: x.id + ' ' + x.size })))],
            ['agent', 'Delivery agent', options(db.agents)],
            ['party', 'Customer / fleet', options(db.customers)],
            ['offer', 'Campaign recipients', options(records(db, 'offerBudget'))],
          ]}
        />
      </div>
      <p>
        Filters include whole invoices. Campaign comparisons group award recipients. Branch net profit
        includes shared expenses and is available with all filters cleared.
      </p>
      <Table
        headers="Stage|Current period|Previous period"
        rows={['booked', 'revenue', 'gross', 'net'].map((key, i) => [
          ['Booked incl. taxes', 'Completed less returns, excl. taxes', 'Gross profit', 'Net profit'][i],
          ...[c, p].map((x) => (x[key] == null ? '—' : money(x[key]))),
        ])}
      />
      <Table
        headers="Invoice|Customer|Placed|Delivered|Settled|Approved returns|Booked"
        rows={c.placed.map((x) => [
          x.id,
          x.name,
          x.date,
          x.completed || '—',
          x.paid === x.total ? x.settled || x.completed || x.date : 'Open',
          db.returns
            .filter((r) => r.doc === x.id && r.status === 'Approved')
            .map((x) => x.id)
            .join(', ') || '—',
          money(x.total),
        ])}
        actions={([id]) => (
          <button className="btn" onClick={() => showDoc(show, id)}>
            Invoice
          </button>
        )}
      />
    </section>
  )
}
