import { Obligations, Incidents } from '../governance/ObligationControls'
import { Privacy, Risks, Findings } from '../governance/ComplianceControls'
import { Entitlements, AccessReviews, DocumentControls } from '../governance/Controls'
import React, { useState } from 'react'
import {
  Board,
  Entry,
  Actions,
  Table,
  Act,
  Metrics,
  num,
  txt,
  select,
  useApp,
  records,
  money,
  Button,
} from './Board'
import { drill } from './shared'
import { transact } from '../domain'
function Race() {
  const { db } = useApp(),
    [result, set] = useState([])
  function race() {
    const data = structuredClone(db),
      p = data.products.find((p) => p.active && !p.verify && p.price && p.shop)
    if (!p) return set([['No stock', 'Receive showroom stock first']])
    const action = {
      type: 'Sale',
      party: data.customers[0].id,
      method: 'Cash',
      lines: [{ id: p.id, qty: 1 }],
      expectedRevision: data.revision,
      requestId: 'race-' + data.revision,
    }
    const user = { role: 'Manager', id: 'demo' }
    try {
      data.controls = { margin: 0 }
      const first = transact(data, user, action)
      const retry = transact(first.db, user, action)
      const rows = [
        ['Till A', first.ref],
        ['Retry · same request', retry.ref],
      ]
      try {
        transact(first.db, user, { ...action, requestId: 'other' })
      } catch (e) {
        rows.push(['Till B · stale revision', e.message])
      }
      set(rows)
    } catch (e) {
      set([['Simulation', e.message]])
    }
  }
  return (
    <>
      <Metrics
        items={[
          ['Current revision', db.revision],
          ['Invoices', db.docs.filter((x) => x.type === 'Sale').length],
          ['Branch', db.branchName || 'Colombo'],
        ]}
      />
      <Actions>
        <Button primary onClick={race}>
          Simulate competing tills
        </Button>
      </Actions>
      <Table headers="Attempt|Result on a disposable copy" rows={result} />
    </>
  )
}
function Staff() {
  return (
    <div>
      <a className="btn gold" href="#settings/access">
        Manage users & access
      </a>
    </div>
  )
}
function Audit() {
  const { db, show } = useApp(),
    rows = db.audit || []
  return (
    <Table
      headers="No.|Date|User|Action|Reference|Changes"
      rows={rows.map((r, i) => [i + 1, r.date, r.user, r.event, r.ref, r.changes.length])}
      actions={([i]) => (
        <button
          className="btn"
          onClick={() =>
            show(
              'Change details',
              <div className="stack">
                {rows[i - 1].changes.map(([k, l, r], j) => (
                  <div key={j}>
                    <b>{k}</b>
                    <p style={{ overflowWrap: 'anywhere' }}>Before · {l}</p>
                    <p style={{ overflowWrap: 'anywhere' }}>After · {r}</p>
                  </div>
                ))}
              </div>,
              true,
            )
          }
        >
          Compare
        </button>
      )}
    />
  )
}
function Backup() {
  const { db, show } = useApp()
  return (
    <>
      <Actions>
        <Entry op="Save snapshot" />
        <Act
          op="Backup plan"
          fields={[num('interval', 'Days between snapshots · 0 disables', db.interval || 0, 0, 30)]}
        />
      </Actions>
      <p>
        Next snapshot · {db.nextBackup || 'Manual only'}. A scheduled copy runs on the next local transaction.
      </p>
      <Table
        headers="Copy|Saved|Documents|Units|Stock cost|Receivables|Cash|Verified"
        rows={(db.snapshots || []).map((s, i) => [
          i + 1,
          s.day,
          ...s.values.map((v, j) => (j < 2 ? v : money(v))),
          s.tested || 'Not tested',
        ])}
        actions={([i]) => (
          <>
            <Act op="Test restore" params={{ index: i - 1 }} />
            <Button
              onClick={() => {
                const c = drill(db.snapshots[i - 1])
                show(
                  'Restored copy · read only',
                  <Table
                    headers="Invoice|Customer|Total"
                    rows={c.docs.map((d) => [d.id, d.name, money(d.total)])}
                  />,
                  true,
                )
              }}
            >
              Inspect copy
            </Button>
          </>
        )}
      />
    </>
  )
}
function Cards() {
  const { db } = useApp(),
    cards = db.cash.filter((x) => x.category === 'Sales' && x.method === 'Card demo')
  return (
    <>
      <Actions>
        <Entry
          op="Match card event"
          disabled={!cards.length}
          fields={[
            select('tx', 'Receipt', cards, (x) => x.id + ' · ' + x.ref + ' · ' + money(x.amount)),
            ['kind', 'Event', ['Capture', 'Settlement', 'Refund']],
            txt('event', 'Gateway reference'),
            num('amount', 'LKR', cards[0]?.amount, 1),
          ]}
        />
      </Actions>
      {!cards.length && <p>Complete a Card demo sale to create the first receipt.</p>}
      <Table
        headers="Receipt|Invoice|Amount|Matched events"
        rows={cards.map((x) => [
          x.id,
          x.ref,
          money(x.amount),
          records(db, 'gateway')
            .filter((y) => y.tx === x.id)
            .map((y) => y.event + ' · ' + y.action + ' ' + money(y.value))
            .join(', ') || 'Unmatched',
        ])}
      />
    </>
  )
}
export function Shared() {
  return (
    <Board
      title="Workspace controls"
      subtitle="Frontend simulation · records stay in this browser and branch."
      panels={[
        [
          'Till sync',
          'Rehearse duplicate submission and stale data handling without changing shop records.',
          Race,
          [],
        ],
        ['Module entitlements', 'Enable or disable selected optional branch capabilities without deleting historical records.', Entitlements, []],
        ['Access recertification', 'Review an exact HR access grant and independently retain or revoke it.', AccessReviews, ['Accounts']],
        ['Document retention', 'Track retention deadlines, hold releases and disposal eligibility.', DocumentControls, ['Accounts']],
        ['Privacy requests', 'Review local access summaries and retention / erasure eligibility without deleting any data.', Privacy, ['Accounts']],
        ['Policy obligations', 'Review dated obligation evidence and track deadlines.', Obligations, ['Accounts']],
        ['Safety incidents', 'Record fictional incident evidence and independently review corrections.', Incidents, ['Inventory']],
        ['Risk mitigation', 'Score risk, independently review the response, then submit and review residual exposure evidence.', Risks, ['Accounts']],
        ['Audit findings', 'Track remediation deadlines, corrections and independent retest outcomes.', Findings, ['Accounts']],
        ['Staff access', 'Manage HR-linked accounts, roles and access conditions under Settings.', Staff, []],
        [
          'Change history',
          'Compare the last 100 actions. Browser records are editable outside this app.',
          Audit,
          [],
        ],
        [
          'Recovery',
          'Restore a local snapshot into an isolated viewer and compare its five control totals. Only the last three copies are retained.',
          Backup,
          [],
        ],
        [
          'Card matching',
          'Match sample gateway events against existing receipts. This does not transfer money or post a second receipt.',
          Cards,
          ['Accounts'],
        ],
        [
          'Access preview',
          'Estimate role visibility and spend review for the active branch. Local preview only.',
          Permissions,
          [],
        ],
        [
          'All-branch backup',
          'Export the browser database and compare a saved copy in isolation.',
          Backups,
          [],
        ],
      ]}
    />
  )
}

import { Permissions, Backups } from '../review/Office'
