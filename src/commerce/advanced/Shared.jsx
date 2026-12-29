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
const role = ['role', 'Role', ['Accounts', 'Inventory', 'Sales', 'HR']],
  mode = ['mode', 'Permissions', ['View only', 'Read and write']]
function Staff() {
  const { db } = useApp()
  return (
    <>
      <Actions>
        <Entry
          op="Add employee login"
          fields={[txt('name', 'Employee'), txt('login', 'Username suffix · staff- is added'), role, mode]}
        />
      </Actions>
      <Table
        headers="ID|Name|Username|Branch|Role|Access|Status"
        rows={records(db, 'staff').map((x) => [
          x.id,
          x.name,
          x.login,
          x.branch,
          x.role,
          x.readOnly ? 'View only' : 'Read and write',
          x.active ? 'Active' : 'Disabled',
        ])}
        actions={([id, , , , r, m, s]) =>
          r === 'Employee' ? (
            <small>Manage in HR files</small>
          ) : (
            <Act
              op="Change employee access"
              params={{ id }}
              fields={[
                [...role, r],
                [...mode, m],
                ['state', 'Status', ['Active', 'Disabled'], s],
              ]}
            >
              Edit
            </Act>
          )
        }
      />
    </>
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
        [
          'Staff access',
          'Use the branch login name and Demo123. Assign the least access needed for the task.',
          Staff,
          [],
        ],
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
