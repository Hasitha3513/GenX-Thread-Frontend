import { MessageTemplates, KnowledgeArticles } from './CommunicationControls'
import { activeTemplates } from './communicationControls.js'
import React, { useState } from 'react'
import {
  Board,
  Entry,
  Act,
  Table,
  records,
  dateKey,
  useApp,
  txt,
  money,
  party,
  note,
  num,
  when,
  Field,
  select,
} from './Board'
import { preferences, ticketStage } from './engagement'
import { companyFor, priceFor } from '../suite/crm'
import { ArtPreview } from '../erp/SeasonalSettings'
import { calendarRows } from '../../seasons/calendar'
import { designs } from '../../seasons/designs'
import { wallet } from '../rewards'
function Offers() {
  const { db, user } = useApp()
  return (
    <>
      {user.role === 'Manager' && (
        <Entry
          op="Create offer"
          fields={[
            txt('name', 'Offer'),
            when('from', 'From'),
            when('to', 'Through', dateKey(30)),
            num('budget', 'Total budget in points', 10000, 1),
            num('days', 'Expiry after award (days)', 90, 1),
            num('remind', 'Reminder lead (days)', 7),
          ]}
        />
      )}
      <Table
        headers="Offer|Campaign|From|Through|Spent|Available|Lifetime"
        rows={records(db, 'offerBudget').map((r) => [
          r.id,
          r.name,
          r.from,
          r.to,
          r.spent,
          r.budget - r.spent,
          r.days + ' days',
        ])}
        actions={([id, , , to, , left]) => (
          <Act
            op="Award points"
            disabled={!left || to < dateKey()}
            params={{ id }}
            fields={[party(db), num('points', 'Points', 1, 1, left)]}
          />
        )}
      />
      <Table
        headers="Date|Customer|Campaign|Points|Expiry"
        rows={records(db, 'offerAward').map((r) => [r.date, r.party, r.offer, r.points, r.until])}
      />
    </>
  )
}
function Wholesale() {
  const { db, user } = useApp(),
    customer = user.role === 'Customer',
    co = companyFor(db, user.id),
    buyer = co?.buyers.includes(user.id)
  function submit(r) {
    return (
      <Act
        op="Import bulk order"
        params={r ? { id: r.id } : {}}
        fields={[
          ['po', 'Company PO', 'text', r?.po, { optional: true }],
          ['site', 'Project site', 'text', r?.site, { optional: true }],
          ['lines', 'SKU,qty · one item per line', 'textarea', r?.raw],
        ]}
      >
        {r ? 'Edit and resubmit' : 'Import bulk order'}
      </Act>
    )
  }
  return (
    <>
      {user.role === 'Manager' &&
        records(db, 'company')
          .filter((c) => c.buyers.length)
          .map((c) => (
            <Act
              key={c.id}
              op="Buyer limit"
              params={{ id: c.id }}
              fields={[['buyer', 'Buyer', c.buyers], num('limit', 'Per order merchandise limit', 100000)]}
            >
              {c.name} · Buyer limits
            </Act>
          ))}
      {co && (
        <Table
          headers="Company PO|Site|Order|Total|Outstanding"
          rows={records(db, 'bulk')
            .filter((r) => r.company === co.id && r.order && (user.id === co.party || user.id === r.party))
            .map((r) => {
              const d = db.docs.find((x) => x.id === r.order)
              return [
                r.po,
                r.site,
                d.id,
                money(d.total),
                money(d.status === 'Cancelled' ? 0 : d.total - d.paid),
              ]
            })}
        />
      )}
      {buyer && (
        <>
          <p>Paste CSV rows from your contract list. The company owner reviews your order before checkout.</p>
          {submit()}
          <Table
            headers="SKU|Brand|Size|Company price"
            rows={db.products
              .filter((p) => p.active && !p.verify)
              .map((p) => [p.id, p.brand, p.size, money(priceFor(db, p, user.id, dateKey(), true))])}
          />
        </>
      )}
      {records(db, 'bulk')
        .filter((r) => !customer || (co?.id === r.company && [co.party, r.party].includes(user.id)))
        .map((r) => (
          <details className="panel" key={r.id}>
            <summary>
              {r.id} · {r.party} · {r.po} {r.site} · {r.lines.length} lines · {r.status}
            </summary>
            <Table
              headers="SKU|Qty|Unit|Check"
              rows={r.lines.map((l) => [l.id, l.qty, money(l.price), l.error || 'Ready'])}
            />
            {buyer && ['Fix lines', 'Pending', 'Rejected'].includes(r.status) && submit(r)}
            {co?.party === user.id && r.status === 'Pending' && (
              <Act
                op="Review bulk order"
                params={{ id: r.id }}
                fields={[
                  ['status', 'Decision', ['Approved', 'Rejected']],
                  txt('note', 'Above-limit approval reason', true),
                ]}
              />
            )}
            {buyer && r.status === 'Approved' && (
              <a className="btn gold" href={'/store/#bulk-' + r.id}>
                Check out
              </a>
            )}
          </details>
        ))}
    </>
  )
}
export function CustomerOptions() {
  const { db, user } = useApp(),
    p = preferences(db, user.id),
    w = wallet(db, user.id)
  return (
    <>
      {w.expiring.map((x) => (
        <p className="hint" key={x.ref}>
          {x.label} · {x.left} points expire after {x.until}
        </p>
      ))}
      <details className="panel">
        <summary>Message preferences · {p?.channel || 'Not configured'}</summary>
        <Act
          op="Save communication preferences"
          fields={[
            ['channel', 'Preferred channel', ['Email', 'SMS', 'WhatsApp', 'Off'], p?.channel],
            ['language', 'Language', ['English', 'සිංහල', 'தமிழ்'], p?.language],
            ...['Orders', 'Service', 'Marketing'].map((k) => [
              k,
              k,
              ['No', 'Yes'],
              p?.[k] || (k === 'Marketing' ? 'No' : 'Yes'),
            ]),
          ]}
        />
      </details>
      {companyFor(db, user.id) && (
        <details className="panel">
          <summary>Company orders</summary>
          <Wholesale />
        </details>
      )}
    </>
  )
}
function Outbox() {
  const { db } = useApp()
  return (
    <>
      <Entry
        op="Queue message"
        fields={[
          party(db),
          ['topic', 'Topic', ['Orders', 'Service', 'Marketing']],
          txt('reference', 'Event reference'),
          note('Message in selected language'),
        ]}
      />
      <Table
        headers="Customer|Channel|Language|Orders|Service|Marketing"
        rows={db.customers.map((c) => {
          const p = preferences(db, c.id)
          return [c.name, p?.channel || 'Off', p?.language, p?.Orders, p?.Service, p?.Marketing]
        })}
      />
      <Table
        headers="Ref|Customer|Channel|Language|Message|History|Status"
        rows={records(db, 'outgoing').map((r) => [
          r.id,
          r.party,
          r.channel,
          r.language,
          r.note,
          r.attempts.map((x) => x.day + ' ' + x.status).join(', '),
          r.status,
        ])}
        actions={([id, , , , , , state]) =>
          state !== 'Delivered' && (
            <>
            <Act
              op="Simulate delivery"
              params={{ id }}
              fields={[['status', 'Test outcome', ['Delivered', 'Failed']]]}
            />
            {state==='Failed'&&<Act op="Queue consented fallback" params={{id}} fields={[select('template','Approved template for new consent',activeTemplates(db,dateKey()),x=>x.code+' · '+x.channel+' · '+x.language),txt('note','Fallback reason')]}/>}
            </>
          )
        }
      />
    </>
  )
}
function Deadlines() {
  const { db } = useApp()
  return (
    <Table
      headers="Case|Issue|Priority|Invoice / claim|Reply due|Resolve by|Owner|Status"
      rows={records(db, 'ticket').map((r) => [
        r.id,
        r.note,
        r.priority,
        r.ref,
        r.replyBy,
        r.resolveBy,
        r.owner || r.supervisor,
        ticketStage(r, dateKey()),
      ])}
      actions={([id, , , , , , , stage]) =>
        stage !== 'Resolved' && (
          <>
            <Act
              op="Set deadlines"
              params={{ id }}
              fields={[
                ['priority', 'Priority', ['Normal', 'High', 'Critical']],
                when('replyBy', 'Reply by'),
                when('resolveBy', 'Resolve by', dateKey(3)),
                txt('supervisor', 'Supervisor'),
                txt('ref', 'Invoice or claim ID', true),
              ]}
            />
            {stage.endsWith('overdue') && <Act op="Escalate ticket" params={{ id }} fields={[note()]} />}
          </>
        )
      }
    />
  )
}
function Campaigns() {
  const { db, user } = useApp(),
    events = calendarRows(db.seasonCalendar),
    [event, set] = useState(events[0].id),
    [design, pick] = useState(''),
    [lang, change] = useState(0)
  const row = events.find((e) => e.id === event) || events[0],
    art = design || row.design
  const manager = user.role === 'Manager'
  return (
    <>
      <Field
        title={'Event · ' + (db.branchName || 'Head office')}
        options={events.map((e) => [e.id, e.name])}
        value={event}
        onChange={(e) => {
          set(e.target.value)
          pick('')
        }}
      />
      <div style={{ width: '100%', maxWidth: 390, margin: 'auto' }}>
        <ArtPreview row={{ ...row, design: art }} language={lang} change={change} pick={pick} />
      </div>
      <Entry op="Save design draft" params={{ event: row.id, design: art }} />
      <Table
        headers="Draft|Event|Design|Author|Reviewer|State"
        rows={records(db, 'designDraft').map((r) => [
          r.id,
          r.name,
          designs[r.theme].find((x) => x.id === r.design)?.name,
          r.user,
          r.approved || '—',
          r.status,
        ])}
        actions={([id, , , author, , status]) => {
          const r = records(db, 'designDraft').find((x) => x.id === id)
          return (
            <>
              <button
                className="btn"
                onClick={() => {
                  set(r.event)
                  pick(r.design)
                }}
              >
                Preview
              </button>
              {manager && status === 'Draft' && author !== user.id && (
                <Act op="Approve design" params={{ id }} />
              )}
              {manager && status === 'Approved' && <Act op="Publish design" params={{ id }} />}
              {manager && status === 'Published' && <Act op="Roll back design" params={{ id }} />}
            </>
          )
        }}
      />
    </>
  )
}
export function Engagement() {
  return (
    <Board
      title="Customer programmes"
      subtitle="Manage benefits, service commitments and campaigns."
      panels={[
        ['Message templates', 'Review versioned multilingual templates and queue with current consent.', MessageTemplates, ['Sales']],
        ['Knowledge articles', 'Publish redacted internally reviewed guidance from resolved support tickets.', KnowledgeArticles, ['Sales']],
        ['Offers', 'Only new campaign awards expire. Customers see reminders in their account.', Offers],
        [
          'Wholesale',
          'Company buyers can paste CSV orders under My account. Owners approve each order there.',
          Wholesale,
        ],
        [
          'Messages',
          'Consent is checked before every simulated send. No external messages leave this browser.',
          Outbox,
        ],
        [
          'Deadlines',
          'Manage replies in Customer services. Route overdue tickets to their supervisor.',
          Deadlines,
        ],
        [
          'Campaigns',
          'Choose a branch above. Preview at phone width, save a draft and have a different manager approve. Publishing only affects this browser.',
          Campaigns,
        ],
      ]}
    />
  )
}
