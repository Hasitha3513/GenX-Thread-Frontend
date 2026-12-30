import React, { useState } from 'react'
import {
  Board,
  Entry,
  Act,
  Table,
  Field,
  records,
  dateKey,
  useApp,
  docs,
  txt,
  money,
  party,
  supplier,
  note,
  num,
  when,
  csv,
  select,
} from './Board'
import { collections, invoices, taxReview } from './treasury'
import { unmatched } from '../suite/counter'
function Promises() {
  const { db } = useApp()
  return (
    <>
      <Table
        headers="Invoice|Customer|Age (days)|Due|Collector|Promise date|Still promised|Next action"
        rows={collections(db, dateKey()).map(({ d, bucket, promise: p, left, late }) => [
          d.id,
          d.name,
          bucket,
          money(d.total - d.paid),
          p?.collector || '—',
          p?.due || '—',
          money(left),
          late ? 'Overdue · ' + p.note : p?.note || 'Call',
        ])}
        actions={([doc]) => (
          <Act
            op="Log promise"
            params={{ doc }}
            fields={[
              txt('collector', 'Collector'),
              when('due', 'Promised by', dateKey(7)),
              num('amount', 'Promised LKR', 1, 1),
              note('Call notes and next step'),
            ]}
          />
        )}
      />
      <Table
        headers="Last call|Invoice|Handled by|Amount|Notes"
        rows={records(db, 'promise').map((r) => [r.date, r.doc, r.collector, money(r.amount), r.note])}
      />
    </>
  )
}
function Groups() {
  const { db } = useApp(),
    bank = records(db, 'bank').filter((r) => !r.tx),
    book = unmatched(db)
  return (
    <>
      <Entry
        op="Reconcile group"
        disabled={!bank.length || !book.length}
        fields={[
          txt('bank', 'Bank IDs separated by commas'),
          txt('book', 'Book IDs separated by commas'),
          num('fee', 'Confirmed fee (LKR)', 0),
          note('Evidence / reason'),
        ]}
      />
      <div className="split">
        <Table headers="Bank ID|Reference|LKR" rows={bank.map((b) => [b.id, b.reference, money(b.amount)])} />
        <Table headers="Book ID|Document|LKR" rows={book.map((c) => [c.id, c.ref, money(c.amount)])} />
      </div>
      <Table
        headers="Group|Bank|Book|Fee|Note"
        rows={records(db, 'bankGroup').map((r) => [
          r.id,
          r.bank.join(', '),
          r.book.join(', '),
          money(r.fee),
          r.note,
        ])}
      />
    </>
  )
}
function Advances() {
  const { db } = useApp(),
    deposits = records(db, 'deposit')
  return (
    <>
      <Entry
        op="Receive deposit"
        fields={[
          party(db),
          txt('reference', 'Unique receipt reference'),
          num('amount', 'LKR', 1, 1),
          ['method', 'Method', ['Cash', 'Bank transfer']],
        ]}
      />
      <Table
        headers="Deposit|Customer|Reference|Received|Unallocated"
        rows={deposits.map((r) => [
          r.id,
          db.customers.find((c) => c.id === r.party)?.name,
          r.reference,
          money(r.amount),
          money(r.left),
        ])}
        actions={([id]) => {
          const r = deposits.find((d) => d.id === id),
            items = invoices(db).filter((d) => d.party === r.party)
          return (
            r.left > 0 && (
              <Act
                op="Apply deposit"
                disabled={!items.length}
                params={{ id }}
                fields={[docs(items), num('amount', 'Apply LKR', 1, 1, r.left)]}
              />
            )
          )
        }}
      />
      <Table
        headers="Date|Deposit|Invoice|Applied"
        rows={records(db, 'allocation').map((r) => [r.date, r.deposit, r.doc, money(r.amount)])}
      />
    </>
  )
}
const period = () => [when('from', 'From', dateKey(-30)), when('to', 'Through')]
function Statements() {
  const { db } = useApp()
  return (
    <>
      <Entry
        op="Compare statement"
        fields={[supplier(db), ...period(), csv('lines', 'One row per entry · document ID, signed LKR')]}
      />
      {records(db, 'supplierCheck').map((r) => (
        <details key={r.id} className="panel">
          <summary>
            {r.supplier} · {r.from} – {r.to} · Net difference {money(r.external - r.book)} ·{' '}
            {r.checks.filter((c) => c.status !== 'Matched').length} exceptions
          </summary>
          <Table
            headers="Document|Entry|Books|Supplier|Result"
            rows={r.checks.map((c) => [c.id, c.label, money(c.amount), money(c.value), c.status])}
          />
        </details>
      ))}
    </>
  )
}
function Taxes() {
  const { db, user } = useApp(),
    rates = records(db, 'taxVersion'),
    [from, start] = useState(dateKey(-30)),
    [to, end] = useState(dateKey())
  const checks = taxReview(db, from, to)
  return (
    <>
      <Entry
        op="Propose tax rate"
        fields={[
          select(
            'tax',
            'Tax',
            db.taxes.filter((t) => !t.legacy),
          ),
          num('rate', 'New rate %', 1, 0.01, 100, 0.01),
          when('from', 'Start'),
          when('to', 'End', dateKey(30)),
          note(),
        ]}
      />
      <Table
        headers="ID|Rule|Rate|Start|End|Author|Status|Approver"
        rows={rates.map((r) => [
          r.id,
          r.rule.name,
          r.rate + '%',
          r.from,
          r.to,
          r.user,
          r.status,
          r.reviewedBy || '—',
        ])}
        actions={([id, , , , , author, status]) =>
          status === 'Pending' &&
          user.role === 'Manager' &&
          author !== user.id && <Act op="Approve tax rate" params={{ id }} />
        }
      />
      <h3>Period review</h3>
      <div className="row wrap">
        <Field type="date" title="From" value={from} onChange={(e) => start(e.target.value)} />
        <Field type="date" title="Through" value={to} onChange={(e) => end(e.target.value)} />
        <Act op="Record tax check" params={{ from, to }} fields={[note('Review notes')]} />
      </div>
      <Table
        headers="Invoice or return|Tax|Levy|Register"
        rows={checks.map((c) => [c.id, money(c.tax), money(c.levy), c.ok ? 'Matched' : 'Review'])}
      />
      <Table
        headers="Checked by|From|Through|Documents|Notes"
        rows={records(db, 'taxCheck').map((r) => [r.user, r.from, r.to, r.count, r.note])}
      />
    </>
  )
}
export function Treasury() {
  const team = ['Accounts']
  return (
    <Board
      title="Collections & close"
      subtitle="Resolve open balances before period close."
      panels={[
        ['Collections', 'Age runs from due date or the invoice date when no terms are set.', Promises, team],
        [
          'Grouped matching',
          'Import rows in Bank reconciliation first. Only the fee posts to expenses.',
          Groups,
          team,
        ],
        [
          'Deposits',
          'Allocate cleared advances to completed sales. The receipt enters the cash book once.',
          Advances,
          team,
        ],
        [
          'Suppliers',
          'Compare signed movements over the same period. Use ledger entry IDs and negative payments.',
          Statements,
        ],
        [
          'Tax review',
          'An independent manager approves each time window. Approved rates override base settings for that period.',
          Taxes,
          team,
        ],
        [
          'Adjustments',
          'A manager must review advance changes. Record recovery against the original failed cheque.',
          Adjustments,
          team,
        ],
        ['Day end', 'Count each settlement location independently.', Closing, team],
        [
          'Chart & journals',
          'Group manual postings into a balanced batch for independent review.',
          Journals,
          team,
        ],
        [
          'Tax simulator',
          'What-if preview only. Each line uses the selected rule set without modifying issued invoices.',
          Simulator,
          team,
        ],
        [
          'Commission recovery',
          'Review overpayments and carry approved adjustments into the next incentive period.',
          Incentives,
          team,
        ],
      ]}
    />
  )
}

import { Adjustments, Closing, Journals, Simulator, Incentives } from '../review/Office'
