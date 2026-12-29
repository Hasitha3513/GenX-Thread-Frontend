import React, { useState } from 'react'
import {
  Desk,
  Act,
  Metrics,
  Table,
  Button,
  Picker,
  num,
  note,
  when,
  select,
  useApp,
  records,
  label,
  money,
  dateKey,
} from './kit'
import { total } from './core'
import { partyName, leadStages, companyFor, reminders, priceFor } from './crm.js'
import { item, sellable } from '../domain.js'
import { showDoc } from '../Documents'
export function Backorder({ p, title }) {
  const { user } = useApp()
  return !user ? (
    <a className="link" href="/login/">
      Sign in for backorder
    </a>
  ) : user.role === 'Customer' ? (
    <Act
      op="Backorder"
      params={{ sku: p.id }}
      fields={[num('qty', 'Quantity', 1, 1, 999)]}
      info={<p>{label(p)} · Get an in-app alert when stock arrives.</p>}
    >
      {title || 'Backorder'}
    </Act>
  ) : null
}
export function CRM() {
  const { db, user, show } = useApp(),
    customer = user.role === 'Customer',
    admin = user.role === 'Manager',
    day = dateKey()
  const company = customer && companyFor(db, user.id),
    name = (id) => partyName(db, id),
    sku = (id) => label(item(db, id))
  const tabs = [
    ...(!customer ? ['Pipeline'] : []),
    'Reminders',
    'Companies',
    'Prices',
    ...(!customer ? ['Reservations'] : []),
    'Backorders',
    'Support',
    'Referrals',
  ]
  const [tab, set] = useState(tabs[0])
  const own = (k) => records(db, k).filter((x) => !customer || x.party === user.id)
  const contacts = select('party', 'Customer', db.customers),
    products = select('sku', 'Tyre', db.products.filter(sellable), label)
  const leads = own('lead'),
    alerts = reminders(db, day).filter((x) => !customer || (x.party === user.id && x.type !== 'Follow-up'))
  const dealers = own('dealer').filter((x) => x.status === 'Active'),
    contracts = own('contract').filter((x) => x.status === 'Active'),
    companies = records(db, 'company').filter((x) => !customer || x.id === company?.id)
  const quotes = db.docs.filter((x) => x.type === 'Quote' && x.status === 'Open' && x.expiry >= day)
  const tickets = own('ticket'),
    orders = own('backorder'),
    refs = records(db, 'referral').filter((x) => !customer || [x.buyer, x.party].includes(user.id))
  const trail = (x) => (
    <Button
      onClick={() =>
        show(
          'Activity · ' + x.id,
          <div className="stack">
            <p>{x.note}</p>
            {x.trail.map((r, i) => (
              <p key={i}>
                {r.date} · {r.user} · {r.stage || r.status} · {r.note}
              </p>
            ))}
          </div>,
        )
      }
    >
      History
    </Button>
  )
  return (
    <Desk
      title={customer ? 'Customer services' : 'Sales & CRM'}
      note="Follow-ups and notifications stay in this demo browser."
      tabs={tabs}
      active={tab}
      onTab={set}
      actions={
        customer ? (
          <a href="#shop" className="btn">
            My account
          </a>
        ) : null
      }
    >
      {tab === 'Pipeline' && (
        <>
          <Metrics
            items={leadStages.map((k) => [
              k,
              money(
                total(
                  leads.filter((x) => x.stage === k),
                  'value',
                ),
              ),
            ])}
          />
          <div>
            <Act
              primary
              op="New lead"
              fields={[
                contacts,
                ['source', 'Source', ['Call', 'Chat', 'Walk-in', 'Referral', 'Web']],
                num('value', 'Expected value', 0),
                when('due', 'Next follow-up'),
                note('Enquiry'),
              ]}
            />
          </div>
          <Table
            headers="Lead|Contact|Source|Value|Next contact|Stage|Details"
            rows={leads.map((x) => [x.id, name(x.party), x.source, money(x.value), x.due, x.stage, x.note])}
            actions={([id]) => (
              <>
                {trail(leads.find((x) => x.id === id))}
                {leads
                  .filter((x) => x.id === id)
                  .map((x) => (
                    <div className="stack" key={x.id}>
                      {x.callback}
                      {x.photo && <img src={x.photo} alt="Tyre sidewall" width="152" />}
                      {!x.quote ? (
                        <Act
                          op="Quote enquiry"
                          params={{ id }}
                          fields={[
                            [
                              'sku',
                              'SKU',
                              db.products.filter((p) => p.active && !p.verify).map((p) => [p.id, p.id]),
                            ],
                            num('qty', 'Quantity', 1, 1),
                            when('expiry', 'Valid until', dateKey(7)),
                          ]}
                        />
                      ) : (
                        x.quote
                      )}
                    </div>
                  ))}
                <Act
                  op="Update lead"
                  params={{ id }}
                  fields={[
                    ['stage', 'Stage', leadStages],
                    when('due', 'Follow-up'),
                    note('Latest conversation'),
                  ]}
                />
              </>
            )}
          />
        </>
      )}
      {tab === 'Reminders' && (
        <>
          <Metrics
            items={[
              ['Due within 7 days', alerts.filter((x) => x.due >= day).length],
              ['Overdue', alerts.filter((x) => x.due < day).length],
              ['Stock available', orders.filter((x) => x.status === 'Ready').length],
            ]}
          />
          <Table
            headers="Type|Reference|Customer|Due|Details"
            rows={alerts.map((x) => [x.type, x.ref, name(x.party), x.due, x.detail])}
            actions={
              !customer &&
              (([type, id]) => (
                <Act
                  op="Dismiss reminder"
                  params={{ key: alerts.find((x) => x.type === type && x.ref === id).key }}
                />
              ))
            }
          />
        </>
      )}
      {tab === 'Companies' && (
        <>
          {admin && (
            <div>
              <Act
                op="Register company"
                fields={[
                  ['name', 'Company'],
                  ['party', 'Owner / approver', contacts[2]],
                ]}
                primary
              />
            </div>
          )}
          {customer && !company && (
            <p>Ask the manager to add this profile to a company. Approved purchases appear in My requests.</p>
          )}
          {companies.map((co) => (
            <div key={co.id} className="panel stack">
              <div className="between wrap">
                <h2>{co.name}</h2>
                {admin && (
                  <Act
                    op="Add buyer"
                    params={{ id: co.id }}
                    fields={[
                      select(
                        'buyer',
                        'Buyer',
                        db.customers.filter((c) => !companyFor(db, c.id)),
                      ),
                    ]}
                  />
                )}
              </div>
              <p>Approver · {name(co.party)}</p>
              {co.buyers.map((id) => (
                <div key={id} className="between">
                  <span>{name(id)}</span>
                  {admin && <Act op="Remove buyer" params={{ id: co.id, buyer: id }} />}
                </div>
              ))}
              {co.buyers.includes(user.id) && (
                <Act
                  primary
                  op="Request purchase"
                  fields={[
                    [
                      'sku',
                      'Company catalogue',
                      db.products
                        .filter(sellable)
                        .map((x) => [x.id, label(x) + ' · ' + money(priceFor(db, x, user.id, day, true))]),
                    ],
                    num('qty', 'Quantity', 1, 1, 999),
                  ]}
                />
              )}
              <Table
                headers="Request|Buyer|Tyre|Qty|Price|Status"
                rows={records(db, 'requisition')
                  .filter(
                    (x) => x.company === co.id && (x.party === user.id || co.party === user.id || !customer),
                  )
                  .map((x) => [
                    x.id,
                    name(x.party),
                    sku(x.sku),
                    x.qty,
                    money(x.price),
                    db.deals.find((d) => d.id === x.id)?.order || x.status,
                  ])}
                actions={([id, , , , , status]) =>
                  status === 'Pending' && co.party === user.id ? (
                    <>
                      <Act op="Company decision" params={{ id, approve: true }}>
                        Approve
                      </Act>
                      <Act op="Company decision" params={{ id, approve: false }}>
                        Decline
                      </Act>
                    </>
                  ) : status === 'Approved' &&
                    db.deals.some(
                      (d) => d.id === id && d.party === user.id && d.status === 'Accepted' && d.expiry >= day,
                    ) ? (
                    <a className="link" href={'/store/#deal-' + id}>
                      Checkout
                    </a>
                  ) : null
                }
              />
            </div>
          ))}
        </>
      )}
      {tab === 'Prices' && (
        <>
          {admin && (
            <div className="row wrap">
              <Act
                op="Dealer terms"
                primary
                fields={[
                  contacts,
                  num('rate', 'Wholesale discount %', 5, 0, 95),
                  num('target', 'Monthly target', 500000, 1),
                ]}
              />
              <Act
                op="Set contract"
                fields={[
                  contacts,
                  products,
                  num('price', 'Fixed unit price', undefined, 1),
                  when('until', 'Valid through', dateKey(30)),
                ]}
              />
            </div>
          )}
          <p>
            Signed-in store customers get the lowest active list, dealer or contract price. Corporate buyers
            use company pricing in purchase requests.
          </p>
          <Table
            headers="Dealer ID|Customer|Discount|Monthly target|Invoiced this month"
            rows={dealers.map((x) => [
              x.id,
              name(x.party),
              x.rate + '%',
              money(x.target),
              money(
                total(
                  db.docs.filter(
                    (d) =>
                      d.party === x.party &&
                      d.type === 'Sale' &&
                      d.status === 'Completed' &&
                      (d.completed || d.date).startsWith(day.slice(0, 7)),
                  ),
                  'total',
                ),
              ),
            ])}
            actions={admin && (([id]) => <Act op="End terms" params={{ id, kind: 'dealer' }} />)}
          />
          <Table
            headers="Agreement|Customer|Tyre|Price|Valid until"
            rows={contracts.map((x) => [
              x.id,
              name(x.party),
              sku(x.sku),
              money(x.price),
              x.until + (x.until < day ? ' · Expired' : ''),
            ])}
            actions={admin && (([id]) => <Act op="End terms" params={{ id, kind: 'contract' }} />)}
          />
        </>
      )}
      {tab === 'Reservations' && (
        <>
          <p>
            Reserve an open quotation through its expiry. Conversion consumes the held stock. Cancellation or
            expiry releases it.
          </p>
          <Table
            headers="Quote|Customer|Expiry|Amount|Reserved until"
            rows={quotes.map((x) => [
              x.id,
              x.name,
              x.expiry,
              money(x.total),
              x.reservedUntil >= day ? x.reservedUntil : '—',
            ])}
            actions={([id, , expiry, , held]) => (
              <>
                <Button onClick={() => showDoc(show, id)}>Open</Button>
                {held === '—' ? (
                  <Act
                    op="Reserve stock"
                    params={{ id }}
                    fields={[when('until', 'Through', expiry, { min: day, max: expiry })]}
                  />
                ) : (
                  <Act op="Release stock" params={{ id }} />
                )}
              </>
            )}
          />
        </>
      )}
      {tab === 'Backorders' && (
        <>
          {!customer && (
            <div>
              <Act
                op="Backorder"
                fields={[contacts, products, num('qty', 'Requested quantity', 1, 1, 999)]}
              />
            </div>
          )}
          <Table
            headers="Request|Date|Customer|Tyre|Quantity|Status|Hold through"
            rows={orders.map((x) => [
              x.id,
              x.date,
              name(x.party),
              sku(x.sku),
              x.qty,
              x.status,
              x.until || '—',
            ])}
            actions={([id, , , , , status]) => (
              <>
                {status === 'Ready' && (
                  <a
                    className="btn"
                    href={'/store/?sku=' + encodeURIComponent(orders.find((x) => x.id === id).sku)}
                  >
                    Shop
                  </a>
                )}
                {['Ready', 'Waiting'].includes(status) && <Act op="Close backorder" params={{ id }} />}
              </>
            )}
          />
        </>
      )}
      {tab === 'Support' && (
        <>
          <div>
            <Act
              op="New ticket"
              primary
              fields={[
                ...(customer ? [] : [contacts]),
                ['category', 'Category', ['Order', 'Delivery', 'Product', 'Billing', 'Complaint']],
                note('Details'),
              ]}
            />
          </div>
          <Table
            headers="Ticket|Customer|Topic|Description|Assigned|Status"
            rows={tickets.map((x) => [x.id, name(x.party), x.category, x.note, x.owner || '—', x.status])}
            actions={([id]) => (
              <>
                {trail(tickets.find((x) => x.id === id))}
                {!customer && (
                  <Act
                    op="Update ticket"
                    params={{ id }}
                    fields={[
                      ['owner', 'Assigned to', ['Sales', 'Accounts', 'Warehouse', 'Manager']],
                      ['status', 'Status', ['Assigned', 'Resolved', 'Reopened']],
                      note('Response'),
                    ]}
                  />
                )}
              </>
            )}
          />
        </>
      )}
      {tab === 'Referrals' && (
        <>
          <div className="row wrap">
            {customer && <b>My code · {user.id}</b>}
            <Act
              op="Use referral"
              fields={
                customer
                  ? [['party', 'Referral code']]
                  : [contacts, select('buyer', 'New buyer', db.customers)]
              }
            />
            {admin && (
              <Act
                op="Referral reward"
                fields={[num('reward', 'Points per new buyer', db.referralBonus ?? 100)]}
              />
            )}
          </div>
          <p>
            {db.referralBonus ?? 100} points for the referrer after the first completed, settled purchase.
            Full returns reverse the bonus.
          </p>
          <Table
            headers="Ref|Referrer|Buyer|Invoice|Points"
            rows={refs.map((x) => [x.id, name(x.party), name(x.buyer), x.invoice || 'Pending', x.issued])}
          />
        </>
      )}
    </Desk>
  )
}
