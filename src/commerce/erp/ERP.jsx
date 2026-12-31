import { authorized, reader, tickets } from '../../domain/operations/model.ts'
import { flows, operationName } from '../../domain/operations/registry.ts'
import OperationsDesk from '../advanced/OperationsDesk'
import StandardWorkpapers from '../advanced/StandardWorkpapers'
import { Subscription, SubscriptionNotice, useSubscription } from '../../features/subscription'
import { Breadcrumbs } from '../../layouts/AdminLayout/Breadcrumbs'
import { PeoplePortal } from '../hr/HR'
import { TyreCare, CareReminders } from '../care/Desk'
import { Categories } from '../tyres/Management'
import { Serials, Warehouse, Claims } from '../suite/Stock'
import { canReviewRequest } from '../suite/finance.js'
import { Financials, Limits } from '../suite/Finance'
import { Garage } from '../suite/Garage'
import { CRM } from '../suite/CRM'
import { reminders } from '../suite/crm'
import { Owner, Analytics, Routes, PeopleDesk, Approvals, Builder, pending } from '../suite/Management'
import { POS, Tills, Suppliers, Bank } from '../suite/Counter'
import { PettyCash } from './PettyCash'
import { pettyBalance } from '../petty.js'
import { Statements } from '../Statements.jsx'
import { canReadDoc, canOpen } from '../access'
import React, { useState, useEffect } from 'react'
import {
  LayoutDashboard, ShieldCheck,
  Boxes,
  Layers,
  Truck,
  Calculator,
  Gift,
  CreditCard,
  BookOpen,
  BookUser,
  MessagesSquare,
  Target,
  MapPinned,
  FileText,
  ShoppingCart,
  ShoppingBag,
  Wallet,
  Coins,
  TrendingUp,
  Landmark,
  ChartNoAxesCombined,
  Users,
  Contact,
  RotateCcw,
  Bell,
  Settings,
  LogOut,
  Menu,
  Search,
  Store,
  ArrowRightLeft,
  TriangleAlert,
  History,
  HandCoins,
  ReceiptText,
  X,
  ChevronRight,
  CheckCheck,
} from 'lucide-react'
import { useApp, Logo, useHash, signOut, useLocal, Badge, Grid, Photo, SearchBox, Empty } from '../context'
import { sum, openBalance, stock, summary, money, dateKey, alerts, label } from '../domain'
import { DocButton, showDoc } from '../Documents'
import { Page, Batches, Inventory, Movements, Docs, People, Returns, NewDoc, openProduct } from './Operations'
import { EarningsBand, Profit, Finance, Reports, Settings as Preferences } from './Finance'
import { Cheques } from './Cheques'
import { Dispatch, AgentPortal } from './Dispatch'
import { Performance } from './Performance'
import { Requests } from '../Negotiation'
import { Taxes } from './Taxes'
import { Books } from './Books'
import { Credit } from './Credit'
import { Rewards } from './Rewards'
import { Insights } from './Insights'
import './erp.css'

import { Shared } from '../advanced/Shared'
import { Sourcing } from '../advanced/Sourcing'
import { Service } from '../advanced/Service'
import { Trade } from '../advanced/Trade'
import { Treasury } from '../advanced/Treasury'
import { Engagement } from '../advanced/Engagement'
import { useScheduledReports, Planning } from '../advanced/Planning'
const sections = [
  [
    'Workspace',
    [
      ['dashboard', 'Dashboard', LayoutDashboard],
      ['approvals', 'Approval centre', CheckCheck],
      ['operations', 'Operations controls', ShieldCheck],
      ['standards', 'Standards workpapers', BookOpen],
      ['owner', 'Owner dashboard', TrendingUp],
      ['notifications', 'Notifications', Bell],
    ],
  ],
  [
    'Operations',
    [
      ['pos', 'Point of sale', ShoppingCart],
      ['tills', 'Cash control', Wallet],
      ['banking', 'Bank matching', Landmark],
      ['serials', 'Tyre passports', Layers],
      ['warehouse', 'Stock control', Boxes],
      ['claims', 'Warranty claims', BookOpen],
      ['financials', 'Financial planning', Calculator],
      ['authorise', 'Spending limits', HandCoins],
      ['garage', 'Fleet & workshop', Truck],
      ['crm', 'Sales & CRM', Contact],

      ['supLedger', 'Supplier ledger', BookUser],
    ],
  ],
  [
    'Management tools',
    [
      ['insights', 'Business insights', ChartNoAxesCombined],
      ['routes', 'Route planning', MapPinned],
      ['payroll', 'HR & payroll', Users],

      ['builder', 'Report builder', FileText],
    ],
  ],
  [
    'Sales',
    [
      ['orders', 'Online orders', ShoppingBag],
      ['offers', 'Price requests', MessagesSquare],
      ['dispatch', 'Area deliveries', MapPinned],
      ['sales', 'Sales & invoices', ShoppingCart],
      ['cheques', 'Cheque register', Landmark],
      ['quotes', 'Quotations', FileText],
      ['returns', 'Returns & exchanges', RotateCcw],
      ['customers', 'Customers', Users],
    ],
  ],
  [
    'Supply',
    [
      ['inventory', 'Inventory', Boxes],
      ['tyre-care', 'Tyre care', BookOpen],
      ['tyre-categories', 'Tyre categories', Layers],
      ['batches', 'Stock batches', Layers],
      ['alerts', 'Stock alerts', TriangleAlert],
      ['movements', 'Stock movements', ArrowRightLeft],
      ['purchases', 'Procurement', Truck],
      ['suppliers', 'Suppliers', Contact],
    ],
  ],
  [
    'Management',
    [
      ['performance', 'Agent incentives', Target],
      ['profit', 'Profit & ROI', TrendingUp],
      ['loyalty', 'Customer loyalty', Gift],
      ['ledgers', 'Customer ledgers', BookUser],
      ['credit', 'Customer credit', CreditCard],
      ['books', 'Accounting', BookOpen],
      ['petty', 'Petty cash', Coins],
      ['taxes', 'Tax register', Calculator],
      ['finance', 'Income & expenses', Wallet],
      ['reports', 'Reports', ChartNoAxesCombined],
      ['history', 'Activity log', History],
      ['shared', 'Workspace controls', Layers],
      ['sourcing', 'Supply desk', Layers],
      ['service', 'Tyre lifecycle', Layers],
      ['trade', 'Sales fulfilment', Layers],
      ['treasury', 'Collections & close', Layers],
      ['engagement', 'Customer programmes', Layers],
      ['planning', 'Management planning', Layers],
      ['subscription', 'Subscription', ReceiptText],
      ['settings', 'Settings', Settings],
    ],
  ],
]
const compact = (n) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
function CashChart({ cash, period }) {
  const [active, set] = useState(null)
  const count = period === 30 ? 10 : 7,
    step = period / count
  const date = (i) => dateKey(1 - period + i * step)
  const fmt = (s) => new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const groups = Array.from({ length: count }, (_, i) => {
    const entries = cash.filter((c) => c.date >= date(i) && c.date < date(i + 1))
    return {
      title: fmt(date(i)) + (step > 1 ? ' – ' + fmt(dateKey((i + 1) * step - period)) : ''),
      tick: fmt(date(i)),
      income: sum(entries, (c) => Math.max(c.amount, 0)),
      expense: sum(entries, (c) => Math.max(-c.amount, 0)),
    }
  })
  const highest = Math.max(1, ...groups.flatMap((x) => [x.income, x.expense]))
  const interval = 10 ** Math.floor(Math.log10(highest))
  const top = (Math.ceil((highest / interval) * 2) / 2) * interval
  const point = active != null ? groups[active] : null
  return (
    <div className="cash-chart">
      <div className="row key">
        <span>Income</span>
        <span>Expenses</span>
      </div>
      <div className="plot">
        {[4, 3, 2, 1, 0].map((n) => (
          <div className="grid-line" key={n} style={{ top: (4 - n) * 25 + '%' }}>
            <span>{compact((top * n) / 4)}</span>
          </div>
        ))}
        {groups.map((g, i) => (
          <button
            key={i}
            aria-label={g.title + ' income ' + money(g.income) + ' expenses ' + money(g.expense)}
            onFocus={() => set(i)}
            onBlur={() => set(null)}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(null)}
            className="bar-group"
          >
            <i style={{ height: (100 * g.income) / top + '%' }} />
            <i style={{ height: (100 * g.expense) / top + '%' }} />
            <span>{g.tick}</span>
          </button>
        ))}
        {point && (
          <div
            className="chart-tip"
            style={{ left: active < count / 2 ? 'auto' : 0, right: active < count / 2 ? 0 : 'auto' }}
          >
            <b>{point.title}</b>
            <div>In {money(point.income)}</div>
            <div>Out {money(point.expense)}</div>
          </div>
        )}
      </div>
    </div>
  )
}
function Dashboard({ period, set }) {
  const { db, show, user } = useApp()
  const current = summary(db, dateKey(1 - period), dateKey())
  const { receipts, spending, net, sales, units, value } = current
  const orders = db.docs.filter((d) => d.online && ['Placed', 'Confirmed', 'Ready'].includes(d.status))
  const low = canOpen(user.role, 'inventory') ? alerts(db) : []
  const manager = canOpen(user.role, 'finance'),
    supply = user.role === 'Inventory'
  const stats = manager
    ? [
        ['Cash received', money(receipts), HandCoins, 'finance', 'All inflows'],
        ['Cash paid out', money(spending), ReceiptText, 'finance', 'All outflows'],
        ['Net cash flow', money(net), Wallet, 'reports', 'Income less expenses'],
        ['Sales', sales.length, ShoppingBag, 'sales', money(current.booked) + ' invoiced'],
      ]
    : supply
      ? [
          ['Stock on hand', units, Boxes, 'inventory', 'Both locations'],
          ['Inventory value', money(value), Wallet, 'inventory', 'At batch cost'],
          ['Low stock', low.length, TriangleAlert, 'alerts', 'Including zero stock'],
          [
            'Open POs',
            db.docs.filter((d) => ['Ordered', 'Partial'].includes(d.status)).length,
            Truck,
            'purchases',
            'Awaiting delivery',
          ],
        ]
      : [
          ['Sales', sales.length, ShoppingBag, 'sales', money(current.booked) + ' invoiced'],
          ['Online orders', orders.length, ShoppingCart, 'orders', 'Awaiting fulfilment'],
          ['Customers', db.customers.length, Users, 'customers', 'Saved contacts'],
          [
            'Pending returns',
            db.returns.filter((r) => r.status === 'Pending').length,
            RotateCcw,
            'returns',
            'Awaiting review',
          ],
        ]
  const recent = supply ? db.docs.filter((d) => d.type === 'Purchase') : sales
  return (
    <Page
      title="Dashboard"
      note={new Date(dateKey() + 'T00:00:00').toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })}
      actions={
        <>
          {!supply && (
            <select aria-label="Dashboard period" value={period} onChange={(e) => set(+e.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="14">Last 14 days</option>
              <option value="30">Last 30 days</option>
            </select>
          )}
          {canOpen(user.role, 'payroll', db) && (
            <a className="btn" href="#payroll">
              <Users /> HR & payroll
            </a>
          )}
          <NewDoc kind={supply ? 'Purchase' : 'Sale'} />
        </>
      }
    >
      <CareReminders />
      {manager && <EarningsBand from={dateKey(1 - period)} to={dateKey()} />}
      <div className="stats">
        {stats.map(([name, val, Icon, to, caption]) => (
          <a className="panel stat" key={name} href={'#' + to}>
            <div className="between">
              <strong>{name}</strong>
              <span>
                <Icon />
              </span>
            </div>
            <h2>{val}</h2>
            <small>{caption}</small>
          </a>
        ))}
      </div>
      {manager && <Insights key={period} period={period} cash={current.cash} />}
      <div className={'dash-body ' + (!manager ? 'single' : '')}>
        {manager && (
          <div className="panel">
            <div className="between">
              <h2>Cash flow</h2>
              <a className="link" href="#reports">
                View reports
              </a>
            </div>
            <CashChart key={period} cash={current.cash} period={period} />
          </div>
        )}
        {user.role === 'Accounts' ? (
          <div className="panel stack">
            <h2>Open balances</h2>
            {['Sale', 'Purchase'].map((type) => (
              <a key={type} className="between tile" href={type === 'Sale' ? '#sales' : '#purchases'}>
                <span>{type === 'Sale' ? 'Customer receivables' : 'Supplier payables'}</span>
                <strong>
                  {money(
                    sum(
                      db.docs.filter((d) => d.type === type && (type === 'Sale' || d.status === 'Received')),
                      openBalance,
                    ),
                  )}
                </strong>
              </a>
            ))}
            <a className="link" href="#cheques">
              Cheque register
            </a>
          </div>
        ) : (
          <div className="panel shortages">
            <div className="between">
              <h2>
                Stock alerts <sup>{low.length}</sup>
              </h2>
              <a className="link" href="#alerts">
                View all
              </a>
            </div>
            {low.slice(0, 4).map((p) => (
              <button className="between" key={p.id} onClick={() => openProduct(show, p)}>
                <Photo p={p} />
                <Badge>{stock(p) ? stock(p) + ' left' : 'Out of stock'}</Badge>
              </button>
            ))}
            {!low.length && <Empty>All stock is above threshold.</Empty>}
          </div>
        )}
      </div>
      <div className="panel dash-recent">
        <div className="between">
          <h2>{supply ? 'Recent purchase orders' : 'Recent sales'}</h2>
          <a className="link" href={supply ? '#purchases' : '#sales'}>
            View all
          </a>
        </div>
        <Grid
          compact
          cols={['Reference', supply ? 'Supplier' : 'Customer', 'Date', 'Amount', 'Status', 'Payment']}
          rows={recent.slice(0, 6)}
          draw={(d) => [
            <DocButton d={d} />,
            d.name,
            d.date,
            <strong>{money(d.total)}</strong>,
            <Badge>{d.status}</Badge>,
            <Badge>{d.paid === d.total ? 'Paid' : d.paid ? 'Partial' : 'Unpaid'}</Badge>,
          ]}
        />
      </div>
    </Page>
  )
}
function Lookup() {
  const { db, user, show } = useApp()
  const subscription = useSubscription(user)
  const [q, set] = useState('')
  const match = (x) => x.toLowerCase().includes(q.trim().toLowerCase())
  const modules = sections
    .flatMap(([, links]) => links)
    .concat([
      ['settings/seasons', 'Seasonal animations', Settings],
      ['settings/access', 'Users & access', Users],
    ])
    .filter(
      ([key, title]) => (key === 'subscription' ? subscription : canOpen(user.role, key, db)) && match(title),
    )
    .slice(0, 6)
  const products = (canOpen(user.role, 'inventory') ? db.products : [])
    .filter((p) => match(label(p) + ' ' + p.id))
    .slice(0, 5)
  const docs = db.docs.filter((d) => canReadDoc(user, d) && match(d.id + ' ' + d.name)).slice(0, 5)
  return (
    <div className="stack">
      <SearchBox value={q} onChange={set} placeholder="Module, tyre, invoice, customer…" />
      {modules.map(([key, title, Icon]) => (
        <a key={key} className="row record" href={'#' + key}>
          <Icon />
          {title}
        </a>
      ))}
      {docs.map((d) => (
        <button className="between record" key={d.id} onClick={() => showDoc(show, d.id)}>
          <strong>
            {d.id} · {d.name}
          </strong>
          <Badge>{d.status}</Badge>
        </button>
      ))}
      {products.map((p) => (
        <button className="between record" key={p.id} onClick={() => openProduct(show, p)}>
          <Photo p={p} />
          <small>{stock(p)} in stock</small>
        </button>
      ))}
      {!modules.length && !docs.length && !products.length && <Empty />}
    </div>
  )
}
function Notifications({ list, read, setRead }) {
  const { show } = useApp()
  return (
    <Page
      title="Notifications"
      note="Order updates, pending returns and stock warnings."
      actions={
        <button className="btn" onClick={() => setRead(list.map((x) => x.id))}>
          <CheckCheck />
          Mark all read
        </button>
      }
    >
      <div className="panel notices">
        {list.map((n) => (
          <button
            className={'between ' + (read.includes(n.id) ? '' : 'new')}
            key={n.id}
            onClick={() => {
              if (!read.includes(n.id)) setRead([...read, n.id])
              if (n.product) openProduct(show, n.product)
              else if (n.doc) showDoc(show, n.doc)
              else location.hash = n.page || 'returns'
            }}
          >
            <span className="row">
              <n.icon />
              <span>
                <strong>{n.title}</strong>
                <small>{n.detail}</small>
              </span>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!list.length && <Empty>No open notifications.</Empty>}
      </div>
    </Page>
  )
}
function MainView({ reviewMode, subscriber, page, selected, notices, period, setPeriod, seasonal, access }) {
  const { db } = useApp()
  switch (page) {
    case 'operations': return <OperationsDesk key={reviewMode ? 'queue':'all'} subscriber={subscriber} initial={reviewMode?'My reviews':'Workflow'} />
    case 'standards': return <StandardWorkpapers />
    case 'serials':
      return <Serials />
    case 'warehouse':
      return <Warehouse />
    case 'claims':
      return <Claims />
    case 'financials':
      return <Financials />
    case 'authorise':
      return <Limits />
    case 'garage':
      return <Garage />
    case 'crm':
      return <CRM />
    case 'owner':
      return <Owner />
    case 'insights':
      return <Analytics />
    case 'routes':
      return <Routes />
    case 'payroll':
      return <PeopleDesk />
    case 'approvals':
      return <Approvals />
    case 'builder':
      return <Builder />
    case 'pos':
      return <POS />
    case 'tills':
      return <Tills />
    case 'banking':
      return <Bank />
    case 'supLedger':
      return <Suppliers />
    case 'inventory':
    case 'alerts':
      return <Inventory low={page === 'alerts'} />
    case 'tyre-care':
      return <TyreCare />
    case 'tyre-categories':
      return <Categories />
    case 'batches':
      return <Batches />
    case 'movements':
      return <Movements />
    case 'orders':
    case 'sales':
    case 'quotes':
    case 'purchases':
      return <Docs page={page} />
    case 'customers':
    case 'suppliers':
      return <People supplier={page === 'suppliers'} />
    case 'returns':
      return <Returns />
    case 'cheques':
      return <Cheques />
    case 'offers':
      return (
        <Page
          title="Price requests"
          note="Review customer messages, record a phone agreement or send a counteroffer. Prices are per tyre."
        >
          <Requests />
        </Page>
      )
    case 'dispatch':
      return <Dispatch />
    case 'performance':
      return <Performance />
    case 'profit':
      return <Profit period={period} />
    case 'loyalty':
      return <Rewards />
    case 'ledgers':
      return <Statements selected={selected} />
    case 'credit':
      return <Credit />
    case 'petty':
      return <PettyCash />
    case 'books':
      return <Books />
    case 'taxes':
      return <Taxes />
    case 'finance':
      return <Finance />
    case 'reports':
      return <Reports />
    case 'shared':
      return <Shared key={page} />
    case 'sourcing':
      return <Sourcing key={page} />
    case 'service':
      return <Service key={page} />
    case 'trade':
      return <Trade key={page} />
    case 'treasury':
      return <Treasury key={page} />
    case 'engagement':
      return <Engagement key={page} />
    case 'planning':
      return <Planning key={page} />
    case 'settings':
      return <Preferences seasonal={seasonal} access={access} />
    case 'notifications':
      return <Notifications {...notices} />
    case 'history':
      return (
        <Page title="Activity log" note="Recent changes made in this browser.">
          <Grid
            rows={db.history}
            cols={['Record', 'Date', 'Event', 'Reference', 'User']}
            draw={(r) => [r.id, r.date, r.event, r.ref, r.user]}
          />
        </Page>
      )
    default:
      return <Dashboard period={period} set={setPeriod} />
  }
}
export default function ERP() {
  const { user } = useApp()
  if (['HR', 'Employee'].includes(user.role)) return <PeoplePortal />
  return user.role === 'Agent' ? <AgentPortal /> : <BackOffice />
}
function BackOffice() {
  useScheduledReports()
  const { user, db, show, close, root } = useApp()
  const subscription = useSubscription(user)
  const [period, setPeriod] = useState(7)
  const [mobile, set] = useState(false)
  const [read, setRead] = useLocal('hmtp:read:' + user.id, [])
  const hash = useHash('dashboard')
  const seasonal = hash === 'settings/seasons',
    access = hash === 'settings/access'
  const route =
    user.role === 'HR'
      ? 'payroll'
      : hash === 'operations/review' ? 'operations' : hash === 'planning/payroll'
        ? 'planning'
        : seasonal || access
          ? 'settings'
          : hash.startsWith('ledgers/')
            ? 'ledgers'
            : hash
  const selected =
    route === 'ledgers'
      ? db.customers.find((c) => hash === 'ledgers/' + encodeURIComponent(c.id))?.id || ''
      : ''
  const nav = sections
    .map(([section, arr]) => [
      section,
      arr.filter(([key]) => (key === 'subscription' ? subscription : canOpen(user.role, key, db))),
    ])
    .filter(([, arr]) => arr.length)
  const [page, title] = nav.flatMap(([, arr]) => arr).find((x) => x[0] === route) || [
    'dashboard',
    'Dashboard',
  ]
  useEffect(() => {
    set(false)
    close()
    document.title = title + ' | HMTP ERP'
  }, [hash])
  useEffect(() => {
    const handle = (e) => {
      if (e.key === 'Escape') set(false)
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        show('Search workspace', <Lookup />)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  const sectionName = nav.find(([, links]) => links.some(([id]) => id === page))?.[0]
  const detail =
    page === 'settings'
      ? access
        ? 'Users & access'
        : seasonal
          ? 'Seasonal animations'
          : ''
      : selected
        ? 'Customer ledger'
        : ''
  const path =
    sectionName && page !== 'dashboard'
      ? [
          { label: sectionName },
          { label: title, href: detail ? '#' + page : undefined },
          ...(detail ? [{ label: detail }] : []),
        ]
      : []
  const low = canOpen(user.role, 'inventory') ? alerts(db) : []
  const orders = db.docs.filter((d) => d.online && ['Placed', 'Confirmed', 'Ready'].includes(d.status))
  const returns = db.returns.filter((r) => r.status === 'Pending')
  const reviews = tickets(db).filter(t=>{
    if(t.status!=='Pending'||user.id===t.user||user.readOnly||!reader(t,user)) return false
    const flow = flows.find(f=>f.id===t.flow)
    return flow && authorized(flow, {...user, subscriber:subscription?.role}) && !user.denied?.includes('op:'+operationName(flow,'Review'))
  })
  const list = [
    ...(reviews.length?[{id:'controls-'+reviews[0].id+'-'+reviews.length,title:'Operations review',detail:reviews.length+' awaiting independent review',icon:CheckCheck,page:'operations/review'}]:[]),
    ...db.ops
      .filter((x) => x.kind === 'approval' && canReviewRequest(user, x, db, dateKey()))
      .map((x) => ({
        id: x.id,
        title: x.reason + ' approval · ' + x.id,
        detail: 'Requested by ' + x.user + ' · ' + x.date,
        icon: CheckCheck,
        page: 'authorise',
      })),
    ...(canOpen(user.role, 'crm')
      ? reminders(db, dateKey()).map((x) => ({
          id: x.key,
          title: x.type + ' · ' + x.ref,
          detail: x.due + ' · ' + x.detail,
          icon: Bell,
          page: 'crm',
        }))
      : []),
    ...(user.role === 'Inventory'
      ? []
      : [
          ...db.cheques
            .filter(
              (c) =>
                (c.status === 'Pending' && c.due <= dateKey()) ||
                (c.status === 'Bounced' && openBalance(db.docs.find((x) => x.id === c.doc)) > 0),
            )
            .map((c) => ({
              id: c.id + c.status,
              icon: Landmark,
              title: c.bank + ' · ' + c.code,
              detail: (c.status === 'Pending' ? 'Deposit due' : 'Bounced') + ' · ' + money(c.amount),
              doc: c.doc,
            })),
          ...(canOpen(user.role, 'offers') ? db.deals : [])
            .filter(
              (x) => ['Requested', 'Offered'].includes(x.status) && x.messages.at(-1).side === 'Customer',
            )
            .map((x) => ({
              id: x.id + '-' + x.messages.length,
              icon: MessagesSquare,
              title: x.id + ' · ' + x.name,
              detail: 'Price request · ' + x.channel,
              page: 'offers',
            })),
          ...orders.map((d) => ({
            id: d.id + d.status,
            icon: ShoppingBag,
            title: d.id + ' · ' + d.status,
            detail: d.name + ' · ' + money(d.total),
            doc: d.id,
          })),
          ...(canOpen(user.role, 'returns') ? returns : []).map((r) => ({
            id: r.id,
            icon: RotateCcw,
            title: r.id + ' · Return pending',
            detail: r.reason,
          })),
        ]),
    ...(canOpen(user.role, 'warehouse')
      ? db.returns
          .filter((r) => r.inspection?.status === 'Quarantined')
          .map((r) => ({
            id: 'hold-' + r.id,
            icon: Boxes,
            title: 'Inspect return · ' + r.id,
            detail: r.qty + ' × ' + r.label + ' · Stock control → Quarantine',
            page: 'warehouse',
          }))
      : []),
    ...(canOpen(user.role, 'petty') && db.pettyPolicy.active && pettyBalance(db) <= db.pettyPolicy.low
      ? [
          {
            id: 'petty-low-' + (db.vouchers[0]?.id || 'empty'),
            title: 'Low petty cash',
            detail: money(pettyBalance(db)) + ' · ' + db.pettyPolicy.name,
            icon: Coins,
            page: 'petty',
          },
        ]
      : []),
    ...(user.role === 'Manager'
      ? db.vouchers
          .filter((v) => v.status === 'Pending')
          .map((v) => ({
            id: v.id,
            title: 'Petty cash approval · ' + v.id,
            detail: v.payee + ' · ' + money(v.amount),
            icon: Coins,
            page: 'petty',
          }))
      : []),
    ...(canOpen(user.role, 'books')
      ? db.journals
          .filter((j) => j.status === 'Pending' && j.user !== user.id)
          .map((j) => ({
            id: j.id,
            title: 'Journal review · ' + j.id,
            detail: money(j.amount) + ' · ' + j.note,
            icon: BookOpen,
            page: 'books',
          }))
      : []),
    ...(canOpen(user.role, 'credit')
      ? db.docs
          .filter((d) => openBalance(d) > 0 && ((d.dueDate && d.dueDate < dateKey()) || d.bankReference))
          .map((d) => ({
            id: 'due-' + d.id,
            title: (d.bankReference ? 'Verify transfer' : 'Overdue credit') + ' · ' + d.id,
            detail: d.name + ' · ' + money(openBalance(d)),
            icon: CreditCard,
            doc: d.id,
          }))
      : []),
    ...low.map((p) => ({
      id: p.id + '-' + stock(p),
      icon: TriangleAlert,
      title: label(p),
      detail: stock(p) + ' left · Reorder at ' + p.min,
      product: p,
    })),
  ]
  const unread = list.filter((x) => !read.includes(x.id)).length
  const counts = {
    approvals: pending(db, user).length,
    offers: list.filter((n) => n.page === 'offers').length,
    notifications: unread,
    petty: list.filter((n) => n.page === 'petty').length,
    alerts: low.length,
    returns: returns.length,
    orders: orders.length,
  }
  return (
    <div className={'erp ' + (mobile ? 'mobile-open' : '')}>
      {mobile && <button className="scrim" aria-label="Close menu" onClick={() => set(false)} />}
      <aside className="rail noprint">
        <div className="brand between">
          <Logo />
          <b>ERP</b>
          <button className="icon mobile" aria-label="Close navigation" onClick={() => set(false)}>
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([section, links]) => (
            <div key={section}>
              <small>{section}</small>
              {links.map(([id, name, Icon]) => (
                <a
                  key={id}
                  href={'#' + id}
                  className={page === id ? 'active' : ''}
                  aria-current={page === id ? 'page' : undefined}
                  onClick={() => set(false)}
                >
                  <Icon />
                  {name}
                  {counts[id] > 0 && <span>{counts[id]}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="rail-bottom">
          <a href="/store/">
            <Store />
            Online store
          </a>
          <button onClick={signOut}>
            <LogOut /> Sign out
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="erp-top between noprint">
          <div className="row">
            <button className="mobile icon" aria-label="Open navigation" onClick={() => set(true)}>
              <Menu />
            </button>
            <button
              className="lookup"
              aria-label="Search workspace"
              onClick={() => show('Search workspace', <Lookup />)}
            >
              <Search />
              <span>Search workspace</span>
              <kbd>Ctrl K</kbd>
            </button>
          </div>
          <div className="row">
            <span className="demo-label">Demo</span>
            <a className="icon notify" aria-label={unread + ' unread notifications'} href="#notifications">
              <Bell />
              {unread > 0 && <i />}
            </a>
            <div className="user row">
              <b>
                {user.name
                  .split(' ')
                  .map((x) => x[0])
                  .join('')}
              </b>
              <div>
                <strong>{user.name}</strong>
                <small>
                  {db.branchName || 'Colombo'} · {user.role}
                  {user.readOnly ? ' · View only' : ''}
                </small>
              </div>
            </div>
            <button className="icon" title="Sign out" aria-label="Sign out" onClick={signOut}>
              <LogOut />
            </button>
          </div>
        </header>
        <main>
          <Breadcrumbs items={path} />
          {page !== 'subscription' && <SubscriptionNotice account={subscription} />}
          {page === 'subscription' ? (
            <Subscription account={subscription} root={root} />
          ) : (
            <MainView reviewMode={hash==='operations/review'} subscriber={subscription?.role}
              key={page}
              page={page}
              seasonal={seasonal}
              access={access}
              selected={selected}
              period={period}
              setPeriod={setPeriod}
              notices={{ list, read, setRead }}
            />
          )}
        </main>
      </div>
    </div>
  )
}
