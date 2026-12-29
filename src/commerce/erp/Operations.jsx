import {
  FeatureFilters,
  ProductProperties,
  ProductFeatures,
  matchesFeatures,
  LotProfile,
  LotFields,
  lotState,
} from '../tyres/Management'
import { Metrics } from '../suite/kit'
import { groupPath } from '../../tyreProfile.js'
import { returnOptions } from '../suite/returnUnits.js'
import { saleTerms } from '../statements.js'
import { LedgerLink } from '../Statements.jsx'
import { adjustment as returnAmounts } from '../billing.js'
import { free, reserved, waitingHold } from '../suite/crm.js'
import React, { useState } from 'react'
import { ArrowRightLeft, Plus, SlidersHorizontal, PackagePlus, Pencil } from 'lucide-react'
import { useApp, Form, Grid, Photo, Field, Badge } from '../context'
import {
  item,
  sum,
  label,
  stock,
  stockState,
  alerts,
  openBalance,
  sellable,
  money,
  permit,
  dateKey,
} from '../domain'
import { batchValue } from '../batches.js'
import { unknown } from '../../catalogue'
import { vehicleTypes } from '../../vehicleGroups'
import { DocButton, CreateDoc, ContactForm, ReturnForm, showDoc } from '../Documents'

export function Page({ title, note, actions, children }) {
  return (
    <div className="stack rise page">
      <div className="between wrap page-head">
        <div>
          <h1>{title}</h1>
          {note && <p>{note}</p>}
        </div>
        <div className="row wrap noprint">{actions}</div>
      </div>
      {children}
    </div>
  )
}
export function NewDoc({ kind, plain = false }) {
  const { show, user } = useApp()
  const title = { Sale: 'New sale', Quote: 'New quotation', Purchase: 'New purchase order' }[kind]
  return permit(user, kind) ? (
    <button
      className={'btn ' + (plain ? '' : 'gold')}
      onClick={() => show(title, <CreateDoc kind={kind} />, true)}
    >
      <Plus />
      {title}
    </button>
  ) : null
}
function ProductForm({ id }) {
  const { db, run } = useApp()
  const p = item(db, id)
  const photos = [
    ...new Map(
      db.products.filter((x) => !x.verify).map((x) => [x.picture, [x.picture, x.brand + ' ' + x.name]]),
    ).values(),
  ]
  return (
    <Form
      button={id ? 'Save tyre' : 'Add tyre'}
      submit={(data) =>
        run(
          { ...data, type: 'product', id, active: data.active === 'on', confirmed: data.confirmed === 'on' },
          'Inventory updated',
        )
      }
    >
      {p ? (
        <>
          <Photo p={p} />
          {p.verify && (
            <>
              <Field
                name="size"
                title="Confirmed tyre size"
                required
                defaultValue={p.size === unknown ? '' : p.size}
              />
              <Field name="rating" title="Ply rating" defaultValue={p.rating === unknown ? '' : p.rating} />
              <Field
                name="construction"
                title="Construction"
                required
                options={[['', 'Choose construction'], 'Radial', 'Bias', 'Solid']}
              />
              <Field name="qty" title="Opening quantity" required type="number" min="0" defaultValue="0" />
              <label>
                <input type="checkbox" name="confirmed" required /> I have checked the size and construction.
              </label>
            </>
          )}
        </>
      ) : (
        <>
          <div className="two">
            <Field title="Brand" name="brand" required />
            <Field title="Pattern / model name" name="name" required />
          </div>
          <div className="two">
            <Field title="Tyre size" name="size" required placeholder="15.5X25" />
            <Field title="Ply rating" name="rating" placeholder="12 PR" />
          </div>

          <Field title="Construction" name="construction" options={['Radial', 'Bias', 'Solid']} />
          <Field
            title="Illustration"
            name="picture"
            options={[['/spin/0.webp', 'Generic HMTP wheel'], ...photos]}
          />
          <Field title="Opening quantity" name="qty" type="number" required min="0" defaultValue="0" />
        </>
      )}
      <Field
        title="Vehicle type"
        name="category"
        defaultValue={p?.category}
        options={[...new Set([...vehicleTypes, p?.category].filter(Boolean))]}
      />
      <ProductProperties p={p} />
      <div className="two">
        <Field name="barcode" title="Unique barcode (optional)" defaultValue={p?.barcode || ''} />
        <Field title="Cost (LKR)" required min="1" type="number" name="cost" defaultValue={p?.cost} />
        <Field
          title="Selling price (LKR)"
          required
          min="1"
          type="number"
          name="price"
          defaultValue={p?.price}
        />
      </div>
      <Field
        title="Low stock threshold"
        type="number"
        name="min"
        required
        min="0"
        defaultValue={p?.min ?? 4}
      />
      <label className="row">
        <input type="checkbox" name="active" defaultChecked={p?.active ?? true} /> Active in demo store
      </label>
    </Form>
  )
}
function StockForm({ id, transfer, batchId }) {
  const { db, run } = useApp()
  const p = item(db, id)
  return (
    <Form
      button={transfer ? 'Transfer' : 'Apply adjustment'}
      submit={(data) => run({ ...data, id, batchId, type: transfer ? 'move' : 'stock' }, 'Stock updated')}
    >
      <Photo p={p} />
      <div className="hint">
        {batchId ? 'Batch ' + db.batches.find((b) => b.id === batchId).code + ' · ' : ''}Showroom {p.shop} ·
        Warehouse {p.depot}
      </div>
      <Field
        title={transfer ? 'Transfer direction' : 'Location'}
        name="place"
        options={
          transfer
            ? [
                ['shop', 'Showroom to warehouse'],
                ['depot', 'Warehouse to showroom'],
              ]
            : [
                ['shop', 'Showroom'],
                ['depot', 'Warehouse'],
              ]
        }
      />
      {!transfer && <Field title="Adjustment" name="direction" options={['Add', 'Remove']} />}
      <Field name="qty" title="Quantity" type="number" required min="1" defaultValue="1" />
      <Field
        title="Reason / reference"
        name="note"
        required
        placeholder={transfer ? 'Replenish showroom' : 'Stock count correction'}
      />
    </Form>
  )
}
export function openProduct(show, p) {
  show('Tyre details', <Inspect id={p.id} />, true)
}
function Inspect({ id }) {
  const { db, show, user } = useApp()
  const p = item(db, id)
  return (
    <div className="stack">
      <div className="between wrap">
        <Photo p={p} />
        <Badge>{stockState(p, db)} </Badge>
      </div>
      <small>
        {p.id} · {p.category} · {p.construction}
      </small>
      <ProductFeatures p={p} />
      <div className="three">
        {[
          ['Showroom', p.shop],
          ['Warehouse', p.depot],
          ['Alert at', p.min],
          ['Latest unit cost', money(p.cost)],
          ['Selling price', money(p.price)],
          ['Stock value', money(batchValue(db, id))],
        ].map(([title, val]) => (
          <div className="tile" key={title}>
            <small>{title}</small>
            <h3>{val}</h3>
          </div>
        ))}
      </div>
      <div className="row wrap">
        {p.active && (
          <a className="btn" target="_blank" rel="noreferrer" href={'/store/?sku=' + encodeURIComponent(id)}>
            View in store
          </a>
        )}
        {permit(user, 'product') && p.verify && (
          <button
            className="btn gold"
            onClick={() => show('Confirm specifications', <ProductForm id={id} />)}
          >
            Confirm & list tyre
          </button>
        )}
        {permit(user, 'stock') && !p.verify && (
          <>
            <button className="btn gold" onClick={() => show('Adjust stock', <StockForm id={id} />)}>
              <SlidersHorizontal /> Adjust stock
            </button>
            <button className="btn" onClick={() => show('Transfer stock', <StockForm id={id} transfer />)}>
              <ArrowRightLeft /> Transfer
            </button>
            <button className="btn" onClick={() => show('Edit tyre', <ProductForm id={id} />)}>
              <Pencil />
              Edit
            </button>
            {p.active && (
              <button
                className="btn"
                onClick={() => show('New purchase order', <CreateDoc kind="Purchase" initial={p} />, true)}
              >
                <PackagePlus /> Reorder
              </button>
            )}
          </>
        )}
        {permit(user, 'Sale') && sellable(p) && stock(p) > 0 && (
          <button
            className="btn"
            onClick={() => show('New sale', <CreateDoc kind="Sale" initial={p} />, true)}
          >
            Sell
          </button>
        )}
      </div>
      <h3>Stock movements</h3>
      <Grid
        compact
        rows={db.moves.filter((m) => m.sku === id)}
        cols={['Date', 'Reason', 'Location', 'Change', 'Balance']}
        draw={(m) => [m.date, m.reason, m.place, m.qty, m.balance]}
      />
    </div>
  )
}
function AddBatch() {
  const { db, run } = useApp()
  const [id, set] = useState(''),
    [features, choose] = useState({})
  const p = item(db, id)
  return (
    <Form
      button="Receive batch"
      submit={(data) => run({ ...data, type: 'stock', direction: 'Add' }, 'Batch received')}
    >
      <div className="row wrap">
        <FeatureFilters
          db={db}
          filters={features}
          set={(v) => {
            choose(v)
            set('')
          }}
        />
      </div>
      <Field
        title="Tyre"
        name="id"
        options={[
          ['', 'Choose a tyre'],
          ...db.products
            .filter((x) => !x.verify && matchesFeatures(db, x, features))
            .map((x) => [x.id, label(x)]),
        ]}
        required
        value={id}
        onChange={(e) => set(e.target.value)}
      />
      <Field
        title="Batch code"
        name="code"
        maxLength="48"
        required
        placeholder="Supplier lot or internal code"
      />
      <div className="two">
        <Field title="Units" name="qty" type="number" min="1" max="9999" required />
        <Field
          title="Cost per tyre (LKR)"
          name="cost"
          type="number"
          key={id}
          min="1"
          defaultValue={p?.cost}
          required
        />
      </div>
      <Field
        title="Location"
        name="place"
        options={[
          ['shop', 'Showroom'],
          ['depot', 'Warehouse'],
        ]}
      />
      <LotFields />
      <Field title="Supplier / receipt reference" name="note" required />
      <small>For deliveries against a purchase order use Procurement → Receive goods instead.</small>
    </Form>
  )
}
export function Batches() {
  const { db, show } = useApp()
  const [filter, set] = useState('All batches'),
    [features, choose] = useState({}),
    [qc, setQC] = useState('')

  const rows = db.batches
    .slice()
    .reverse()
    .filter(
      (b) =>
        filter === 'All batches' ||
        (filter === 'Depleted' ? !stock(b) : filter === 'Showroom' ? b.shop : b.depot),
    )
    .filter(
      (b) =>
        matchesFeatures(db, item(db, b.sku), features) &&
        (!qc || (qc === 'No DOT' ? !b.dot : lotState(b) === qc)),
    )
    .map((b) => {
      const p = item(db, b.sku)
      return {
        ...b,
        tyre: label(p),
        groupName: groupPath(db, p),
        supplierName: db.suppliers.find((x) => x.id === b.supplier)?.name || '',
        tread: p.tread,
      }
    })
  const csv = (b) => [
    b.code,
    b.tyre,
    b.date || 'Opening',
    b.ref,
    b.shop,
    b.depot,
    b.cost,
    b.cost * stock(b),
    lotState(b),
    b.dot || '—',
    b.bin || '—',
    b.supplierName,
    b.groupName,
    b.tread,
  ]
  return (
    <Page
      title="Stock batches"
      note="Oldest stock goes first within each location. Select a batch to trace its movements."
      actions={
        <button className="btn gold" onClick={() => show('Receive batch', <AddBatch />)}>
          <Plus />
          Receive batch
        </button>
      }
    >
      <Metrics
        items={[
          ['Matching batches', rows.length],
          ['Units', sum(rows, stock)],
          [
            'On quality hold',
            sum(
              rows.filter((b) => b.qualityHold),
              stock,
            ),
          ],
          ['Stock value', money(sum(rows, (b) => b.cost * stock(b)))],
        ]}
      />
      <Grid
        cols={[
          'Batch',
          'Tyre',
          'Received',
          'Reference',
          'Showroom',
          'Warehouse',
          'Unit cost',
          'Value',
          'State',
          'DOT',
          'Bin',
          'Supplier',
          'Category',
          'Pattern',
        ]}
        rows={rows}
        filename="Stock batches"
        csv={csv}
        tools={
          <>
            <FeatureFilters db={db} filters={features} set={choose} />
            <select aria-label="Batch status" value={qc} onChange={(e) => setQC(e.target.value)}>
              <option value="">All states</option>
              {['Available', 'Quality hold', 'Recall', 'Depleted', 'No DOT'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select aria-label="Filter batches" value={filter} onChange={(e) => set(e.target.value)}>
              {['All batches', 'Showroom', 'Warehouse', 'Depleted'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </>
        }
        draw={(b) => [
          <button
            className="link"
            onClick={() => show('Batch · ' + b.code, <BatchDetails batchId={b.id} />, true)}
          >
            {b.code}
          </button>,
          ...csv(b).slice(1, 6),
          money(b.cost),
          money(b.cost * stock(b)),
          ...csv(b).slice(8),
        ]}
      />
    </Page>
  )
}
function BatchDetails({ batchId }) {
  const { db, show } = useApp()
  const b = db.batches.find((x) => x.id === batchId)
  return (
    <div className="stack">
      <Photo p={item(db, b.sku)} />
      <LotProfile b={b} />
      <div className="between wrap">
        <strong>
          Showroom {b.shop} · Warehouse {b.depot}
        </strong>
        {!!stock(b) && (
          <button
            className="btn"
            onClick={() => show('Transfer batch', <StockForm transfer batchId={b.id} id={b.sku} />)}
          >
            Transfer batch
          </button>
        )}
      </div>
      <Grid
        compact
        rows={db.moves.filter((m) => m.parts?.some((x) => x.batch === batchId))}
        cols={['Date', 'Reference', 'Reason', 'Location', 'Units']}
        draw={(m) => [
          m.date,
          m.ref,
          m.reason,
          m.place,
          Math.sign(m.qty) *
            sum(
              m.parts.filter((t) => t.batch === batchId),
              (x) => x.qty,
            ),
        ]}
      />
    </div>
  )
}
export function Inventory({ low }) {
  const { db, user, show } = useApp()
  const [status, set] = useState(''),
    [category, filter] = useState(''),
    [features, choose] = useState({})
  const availability = (p) => {
    const held =
        reserved(db, p.id, dateKey()) +
        waitingHold(db, p.id, dateKey()) +
        sum(
          db.ops.filter((x) => x.kind === 'job' && x.status === 'Assigned' && x.call?.sku === p.id),
          (x) => x.call.qty,
        ),
      avail = free(db, p, dateKey())
    return [
      Math.max(0, avail),
      held,
      stock(p) - held - avail,
      db.docs
        .filter((d) => d.type === 'Purchase' && ['Ordered', 'Partial'].includes(d.status))
        .flatMap((d) => d.lines)
        .filter((l) => l.id === p.id)
        .reduce((n, l) => n + l.qty - l.received, 0),
    ]
  }
  const rows = (low ? alerts(db) : db.products).filter(
    (p) =>
      (!status || stockState(p, db) === status) &&
      (!category || p.category === category) &&
      matchesFeatures(db, p, features),
  )
  const cols = [
    'Tyre',
    'Available',
    'Held',
    'Blocked',
    'Incoming',
    'Total',
    'Showroom',
    'Warehouse',
    'Minimum',
    'Price',
    'Status',
    'Category',
    'Pattern',
    'Season',
  ]
  return (
    <Page
      title={low ? 'Stock alerts' : 'Inventory'}
      note={
        low
          ? 'Replenish tyres at or below their minimum quantity.'
          : 'Select a tyre to adjust quantities, transfer stock or edit pricing.'
      }
      actions={
        <>
          {permit(user, 'product') && (
            <a className="btn" href="#tyre-categories">
              Categories
            </a>
          )}
          <a className="btn" href="#movements">
            <ArrowRightLeft /> Movements
          </a>
          {permit(user, 'product') && (
            <button className="btn gold" onClick={() => show('New tyre', <ProductForm />)}>
              <Plus />
              Add tyre
            </button>
          )}
        </>
      }
    >
      <Grid
        cols={cols}
        filename="Inventory"
        rows={rows}
        tools={
          <>
            <FeatureFilters db={db} filters={features} set={choose} />
            <select aria-label="Stock status" value={status} onChange={(e) => set(e.target.value)}>
              <option value="">All statuses</option>
              {[...new Set((low ? alerts(db) : db.products).map((p) => stockState(p, db)))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select aria-label="Vehicle type" value={category} onChange={(e) => filter(e.target.value)}>
              <option value="">All vehicles</option>
              {vehicleTypes.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </>
        }
        draw={(p) => [
          <button className="record" onClick={() => openProduct(show, p)}>
            <Photo p={p} />
          </button>,
          ...availability(p),
          <strong>{stock(p)}</strong>,
          p.shop,
          p.depot,
          p.min,
          p.verify ? '—' : money(p.price),
          <Badge>{stockState(p, db)}</Badge>,
          groupPath(db, p),
          p.tread || '—',
          p.season || '—',
        ]}
        csv={(p) => [
          label(p),
          ...availability(p),
          stock(p),
          p.shop,
          p.depot,
          p.min,
          p.price,
          stockState(p, db),
          groupPath(db, p),
          p.tread || '',
          p.season || '',
        ]}
      />
    </Page>
  )
}
export function Movements() {
  const { db } = useApp()
  const [place, set] = useState('')
  const values = (m) => [
    m.date,
    m.label,
    m.place === 'depot' ? 'Warehouse' : 'Showroom',
    m.qty,
    m.balance,
    m.reason,
    m.ref,
    m.user,
  ]
  return (
    <Page
      title="Stock movements"
      note="Each transfer records both locations."
      actions={
        <a className="btn" href="#inventory">
          View inventory
        </a>
      }
    >
      <Grid
        filename="Movements"
        cols={['Date', 'Tyre', 'Location', 'Change', 'Balance', 'Reason', 'Reference', 'By']}
        rows={db.moves.filter((m) => !place || m.place === place)}
        tools={
          <select aria-label="Location" onChange={(e) => set(e.target.value)}>
            <option value="">Both locations</option>
            <option value="shop">Showroom</option>
            <option value="depot">Warehouse</option>
          </select>
        }
        draw={values}
        csv={values}
      />
    </Page>
  )
}
const docStatus = (d) => (d.status === 'Open' && d.expiry < dateKey() ? 'Expired' : d.status)
export function Docs({ page }) {
  const { db, show } = useApp()
  const [status, set] = useState(''),
    [balance, filter] = useState(false),
    [method, pick] = useState('')
  const [kind, title, note] = {
    orders: ['Sale', 'Online orders', 'Confirm, prepare and complete web orders.'],
    sales: ['Sale', 'Sales & invoices', 'Counter sales, web orders and outstanding customer balances.'],
    quotes: ['Quote', 'Quotations', 'Print a quotation or convert an accepted offer into a sale.'],
    purchases: ['Purchase', 'Procurement', 'Create a purchase order, receive stock and pay the supplier.'],
  }[page]
  const quote = kind === 'Quote',
    buy = kind === 'Purchase'
  const list = db.docs.filter((d) => d.type === kind && (page !== 'orders' || d.online))
  const rows = list.filter(
    (d) =>
      (!status || docStatus(d) === status) &&
      (!balance || openBalance(d) > 0) &&
      (!method || saleTerms(d) === method),
  )
  return (
    <Page title={title} note={note} actions={page !== 'orders' && <NewDoc kind={kind} />}>
      <Grid
        cols={[
          'Reference',
          buy ? 'Supplier' : 'Customer',
          'Date',
          quote ? 'Valid through' : buy ? 'Expected' : 'Channel',
          'Total',
          ...(quote ? [] : ['Balance']),
          'Status',
          '',
        ]}
        rows={rows}
        filename={page}
        tools={
          <>
            {kind === 'Sale' && (
              <select aria-label="Sale terms" value={method} onChange={(e) => pick(e.target.value)}>
                <option value="">All sale terms</option>
                {[...new Set(list.map(saleTerms))].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            )}
            {!quote && (
              <label className="row">
                <input type="checkbox" checked={balance} onChange={(e) => filter(e.target.checked)} />{' '}
                Outstanding
              </label>
            )}
            <select aria-label="Filter by status" onChange={(e) => set(e.target.value)}>
              <option value="">All statuses</option>
              {[...new Set(list.map(docStatus))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </>
        }
        draw={(d) => [
          <DocButton d={d} />,
          d.name,
          d.date,
          quote || buy ? d.expiry : (d.online ? 'Online' : 'Counter') + ' · ' + saleTerms(d),
          <strong>{money(d.total)}</strong>,
          ...(quote ? [] : [money(openBalance(d))]),
          <Badge>{docStatus(d)}</Badge>,
          <button className="btn sm" onClick={() => showDoc(show, d.id)}>
            Open
          </button>,
        ]}
        csv={(d) => [
          d.id,
          d.name,
          d.date,
          quote || buy ? d.expiry : (d.online ? 'Online' : 'Counter') + ' · ' + saleTerms(d),
          d.total,
          ...(quote ? [] : [openBalance(d)]),
          docStatus(d),
          '',
        ]}
      />
    </Page>
  )
}
export function People({ supplier }) {
  const { db, user, show } = useApp()
  const noun = supplier ? 'supplier' : 'customer',
    rows = supplier ? db.suppliers : db.customers
  function edit(row) {
    show((row ? 'Edit ' : 'New ') + noun, <ContactForm supplier={supplier} row={row} />)
  }
  function details(row) {
    const docs = db.docs.filter((d) => d.party === row.id)
    show(
      row.name,
      <div className="stack">
        <p>
          {row.phone} · {row.email}
        </p>
        <p>{row.address}</p>
        <Grid
          compact
          rows={docs}
          cols={['Reference', 'Date', 'Total', 'Status']}
          draw={(d) => [<DocButton d={d} />, d.date, money(d.total), <Badge>{docStatus(d)}</Badge>]}
        />
        {permit(user, noun) && (
          <button className="btn" onClick={() => edit(row)}>
            Edit {noun}
          </button>
        )}
      </div>,
      true,
    )
  }
  return (
    <Page
      title={supplier ? 'Suppliers' : 'Customers'}
      actions={
        permit(user, noun) && (
          <button className="btn gold" onClick={() => edit()}>
            <Plus /> New {noun}
          </button>
        )
      }
    >
      <Grid
        rows={rows}
        cols={['Name', 'Phone', 'Email', 'Address', 'Balance', '']}
        draw={(c) => [
          <button className="link" onClick={() => details(c)}>
            {c.name}
          </button>,
          c.phone,
          c.email,
          c.address,
          money(
            sum(
              db.docs.filter((d) => d.party === c.id),
              openBalance,
            ),
          ),
          <div className="row">
            <button className="btn sm" onClick={() => details(c)}>
              History
            </button>
            {!supplier && <LedgerLink id={c.id} />}
          </div>,
        ]}
      />
    </Page>
  )
}
export function ReturnReview({ id }) {
  const { db, run, user } = useApp()
  const r = db.returns.find((x) => x.id === id)
  if (!r) return <p>Return no longer available.</p>
  return <Review key={r.id} r={r} db={db} run={run} user={user} />
}
function Review({ r, db, run, user }) {
  const replacement = item(db, r.exchange)
  const adjustment = r.status === 'Pending' ? returnAmounts(db, r, replacement).delta : r.delta
  const credit = Math.min(openBalance(db.docs.find((d) => d.id === r.doc)), Math.max(0, -adjustment))
  const needsOther =
    user.role !== 'Manager' &&
    adjustment + credit < 0 &&
    (r.requestedBy === user.id || db.docs.find((d) => d.id === r.doc)?.user === user.id)
  const pending = r.status === 'Pending' && permit(user, 'resolve') && !needsOther
  const [restock, toggle] = useState(false)
  const [serials, select] = useState([])
  const [scan, setScan] = useState('')
  const [confirmed, confirm] = useState(false)
  const options = pending && returnOptions(db, r.doc, r.sku)
  const untagged = r.qty - serials.length
  const tracked = !!options.tags?.length
  const ready = !tracked || (!scan.trim() && (!untagged || (untagged <= options.loose && confirmed)))
  const toggleTag = (code) => {
    select(serials.includes(code) ? serials.filter((x) => x !== code) : [...serials, code])
    confirm(false)
  }
  return (
    <div className="stack">
      <h3>
        {r.name} · {r.doc}
      </h3>
      <p>
        {r.qty} × {r.label}
      </p>
      <p>{r.reason}</p>
      {replacement && (
        <>
          <b>Replacement</b>
          <Photo p={replacement} />
        </>
      )}
      {pending ? (
        <>
          <div className="hint">
            {adjustment > 0 ? 'Collect ' : 'Refund '}
            {money(Math.abs(adjustment) - credit)} on approval.{' '}
            {credit > 0 && 'Invoice credit ' + money(credit)}
          </div>
          {tracked && (
            <div className="tile stack">
              <strong>
                Returned tyres · {serials.length} of {r.qty} selected
              </strong>
              <small>Scan a QR label using a keyboard scanner or select the serial on the tyre.</small>
              <form
                className="row wrap"
                onSubmit={(e) => {
                  e.preventDefault()
                  const code = scan.trim().toUpperCase()
                  const input = e.currentTarget.elements.scan
                  const error = serials.includes(code)
                    ? 'Already selected.'
                    : !options.issued.some((x) => x.serial === code)
                      ? 'No matching serial on this invoice.'
                      : !untagged
                        ? 'Return quantity reached.'
                        : ''
                  if (error) {
                    input.setCustomValidity(error)
                    input.reportValidity()
                    return
                  }
                  toggleTag(code)
                  setScan('')
                  input.focus()
                }}
              >
                <input
                  className="input"
                  aria-label="Scan tyre serial"
                  name="scan"
                  value={scan}
                  placeholder="Scan or enter serial"
                  maxLength={45}
                  onChange={(e) => {
                    e.target.setCustomValidity('')
                    setScan(e.target.value)
                  }}
                />
                <button className="btn sm" disabled={!scan.trim()}>
                  Add serial
                </button>
              </form>
              <div className="row wrap">
                {options.issued.map((unit) => (
                  <button
                    key={unit.id}
                    type="button"
                    aria-pressed={serials.includes(unit.serial)}
                    className={'btn sm ' + (serials.includes(unit.serial) ? 'gold' : '')}
                    disabled={!untagged && !serials.includes(unit.serial)}
                    onClick={() => toggleTag(unit.serial)}
                  >
                    {serials.includes(unit.serial) && '✓ '}
                    {unit.serial}
                  </button>
                ))}
              </div>
              {untagged > 0 && options.loose >= untagged && (
                <label className="row">
                  <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />I
                  checked {untagged} untagged tyre(s)
                </label>
              )}
              {options.issued.length + options.loose < r.qty && (
                <small>Warranty replacements cannot be returned on this invoice.</small>
              )}
            </div>
          )}
          <label className="row">
            <input type="checkbox" checked={restock} onChange={(e) => toggle(e.target.checked)} /> Inspected
            and suitable for resale
          </label>
          {!restock && (
            <small role="status">
              Approval places these tyres in Stock control → Quarantine. They cannot be sold until released.
            </small>
          )}
          <div className="row end">
            <button
              className="btn"
              onClick={() => run({ type: 'resolve', id: r.id, approve: false }, 'Request rejected')}
            >
              Reject
            </button>
            <button
              className="btn gold"
              disabled={!ready}
              onClick={() =>
                run(
                  { type: 'resolve', id: r.id, approve: true, restock, serials, untagged },
                  'Return processed',
                )
              }
            >
              Approve
            </button>
          </div>
        </>
      ) : (
        <>
          <Badge>{r.status}</Badge>
          {!!r.serials?.length && <small>Returned serials · {r.serials.join(', ')}</small>}
          {needsOther && r.status === 'Pending' && <p>Independent refund review required.</p>}
          {r.status === 'Approved' && (
            <p>
              {r.inspection?.status || (r.restock ? 'Restocked' : 'Kept out of sellable stock')} · Net
              adjustment {money(r.delta)}
              {r.inspection?.note && (
                <small>
                  {r.inspection.day} · {r.inspection.reviewedBy} · {r.inspection.note}
                </small>
              )}
            </p>
          )}
        </>
      )}
    </div>
  )
}
export function Returns() {
  const { db, show } = useApp()
  const valid = db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed')
  return (
    <Page
      title="Returns & exchanges"
      note="Credits reduce the unpaid balance first. Exchanges require a settled invoice."
      actions={
        <button
          className="btn gold"
          onClick={() =>
            show(
              'Choose an invoice',
              <Grid
                rows={valid}
                cols={['Invoice', 'Customer', 'Total', '']}
                draw={(d) => [
                  d.id,
                  d.name,
                  money(d.total),
                  <button className="btn sm" onClick={() => show('Return or exchange', <ReturnForm d={d} />)}>
                    Select
                  </button>,
                ]}
              />,
              true,
            )
          }
        >
          <Plus /> New return
        </button>
      }
    >
      <Grid
        rows={db.returns}
        cols={['Reference', 'Invoice', 'Customer', 'Resolution', 'Qty', 'Status', '']}
        draw={(r) => [
          r.id,
          <DocButton d={{ id: r.doc }} />,
          r.name,
          r.exchange ? 'Exchange' : 'Refund',
          r.qty,
          <Badge>{r.inspection?.status || r.status}</Badge>,
          <button className="btn sm" onClick={() => show(r.id, <ReturnReview id={r.id} />)}>
            Review
          </button>,
        ]}
      />
    </Page>
  )
}
