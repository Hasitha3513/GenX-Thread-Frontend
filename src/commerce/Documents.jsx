import { costCentres } from './suite/finance.js'
import { unitOptions } from '../domain/operations/posting.ts'
import { strictPurchase, purchasePayable } from '../domain/rules/purchaseMatching.js'
import { LotFields, CategorySelect } from './tyres/Management'
import { belongs, groupPath } from '../tyreProfile.js'
import { isTransferOrder, awaitingTransfer, pickupBlock, canConvertPickup, terms, addDays } from './orders.js'
import { saleTerms } from './statements.js'
import { canReadDoc, canOpen, canVerifyTransfer } from './access'
import { effectiveTaxes, bill } from './billing.js'
import { t as tr } from './suite/locale'
import React, { useState } from 'react'
import { Plus, Trash2, FileText } from 'lucide-react'
import { useApp, Photo, Grid, Field, Form, Badge, Print, Logo, SearchBox } from './context'
import {
  money,
  stock,
  item,
  label,
  openBalance,
  staff,
  permit,
  unitsLeft,
  stages,
  dateKey,
  sellable,
  methods,
  payable,
} from './domain'
export function ContactForm({ supplier = false, row }) {
  const { user, run } = useApp()
  const r = row || {}
  return (
    <Form
      submit={(data) => run({ type: supplier ? 'supplier' : 'customer', id: r.id, ...data }, 'Contact saved')}
    >
      {!staff(user) && <small>Use sample contact details in this preview.</small>}
      <Field
        title={supplier ? 'Supplier name' : 'Customer name'}
        name="name"
        required
        defaultValue={r.name}
        maxLength={75}
      />
      <Field title="Phone" name="phone" type="tel" required defaultValue={r.phone} maxLength={23} />
      <Field title="Email" name="email" type="email" defaultValue={r.email} />
      <Field title="Address" name="address" defaultValue={r.address} maxLength={180} />
    </Form>
  )
}
export function Pick({ products, onPick }) {
  const [q, set] = useState('')
  const { db } = useApp()
  const [group, choose] = useState('')
  const list = products.filter(
    (p) =>
      belongs(db, p, group) &&
      [label(p), p.id, p.tread, p.season, p.category, groupPath(db, p)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  return (
    <div className="picker">
      <CategorySelect db={db} value={group} onChange={choose} />
      <SearchBox value={q} onChange={set} placeholder="Search by tyre, size or SKU" />
      <div className="pick-scroll">
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            className="between"
            onClick={() => {
              onPick(p)
              set('')
            }}
          >
            <Photo p={p} />
            <small>{stock(p)} in stock</small>
            <Plus />
          </button>
        ))}
        {!list.length && <p>No matches</p>}
      </div>
    </div>
  )
}
function CreditInfo({ party, amount }) {
  const { db } = useApp()
  const day = dateKey()
  const policy = terms(db, party, day)
  return (
    <div className="hint" role="status">
      <b>
        {!policy.enabled
          ? 'Credit disabled'
          : policy.overdue
            ? 'Overdue invoices'
            : amount > policy.available
              ? 'Limit exceeded'
              : 'Due ' + addDays(day, policy.days)}
      </b>
      <small>
        {money(policy.available)} available · {money(amount)} requested
      </small>
    </div>
  )
}
function Payment({ account = false, purchase = false, party, amount }) {
  const { db } = useApp()
  const options = purchase ? methods : account ? db.tenders.counter : db.tenders.receipts
  const [selected, set] = useState(options[0])
  const method = options.includes(selected) ? selected : options[0]
  return (
    <>
      <Field
        title="Payment method"
        name="method"
        value={method}
        onChange={(e) => set(e.target.value)}
        options={options}
      />
      {method === 'On account' && <CreditInfo party={party} amount={amount} />}
      {method === 'Cheque' && (
        <>
          <Field title="Bank" name="bank" required />
          <Field title="Cheque number" name="chequeNo" required />
          <Field title="Cheque date" type="date" name="due" defaultValue={dateKey()} required />
          <small>Recorded as outstanding until cleared.</small>
        </>
      )}
    </>
  )
}
export function Charges({ invoice }) {
  if (!invoice) return null
  return (
    <>
      {invoice.discount > 0 && (
        <div className="between">
          <span>Discount</span>
          <strong>−{money(invoice.discount)}</strong>
        </div>
      )}
      {invoice.charges
        .filter((c) => c.kind !== 'Levy')
        .map((c) => (
          <div className="between" key={c.id}>
            <span>
              {c.name} · {c.rate}%{c.base !== 100 ? ' on ' + c.base + '%' : ''}
            </span>
            <strong>{money(c.amount)}</strong>
          </div>
        ))}
    </>
  )
}
export function CreateDoc({ kind, initial }) {
  const { db, run, show } = useApp()
  const purchase = kind === 'Purchase',
    sale = kind === 'Sale'
  const make = (p) => ({ id: p.id, qty: 1, price: purchase ? p.cost : p.price })
  const [lines, set] = useState(initial ? [make(initial)] : [])
  const [party, setParty] = useState((purchase ? db.suppliers : db.customers)[0]?.id)
  const invoice = bill(lines, effectiveTaxes(db, dateKey()), purchase)
  const modify = (id, part) => set(lines.map((l) => (l.id === id ? { ...l, ...part } : l)))
  const action = sale ? 'Create invoice' : purchase ? 'Save purchase order' : 'Generate quotation'
  return (
    <Form
      button={action}
      disabled={!lines.length}
      submit={(data) => run({ type: kind, lines, ...data }, null, (id) => showDoc(show, id))}
    >
      <div className="two">
        <Field
          title={purchase ? 'Supplier' : 'Customer'}
          name="party"
          onChange={(e) => setParty(e.target.value)}
          options={(purchase ? db.suppliers : db.customers).map((c) => [c.id, c.name])}
          required
        />
        {sale ? (
          <Payment account party={party} amount={invoice.grand} />
        ) : purchase ? (
          <Field
            title="Expected delivery"
            name="expiry"
            type="date"
            min={dateKey()}
            defaultValue={dateKey(7)}
          />
        ) : (
          <Field
            title="Valid through"
            name="expiry"
            type="date"
            required
            min={dateKey()}
            defaultValue={dateKey(db.settings.valid)}
          />
        )}
      </div>
      {purchase && <div className="two">
        <Field title="Cost centre" name="costCentre" options={costCentres.map(x => [x,x])} defaultValue="Operations" />
        <Field key={party} title="Approved supplier agreement (optional)" name="agreement" options={[[ '', 'No agreement' ], ...(db.ops || []).filter(x => x.kind === 'purchaseAgreement' && x.party === party && x.status === 'Approved' && x.from <= dateKey() && x.until >= dateKey()).map(x => [x.id, x.id + ' · ' + x.sku + ' · ' + money(x.price)])]} />
      </div>}
      {purchase && <div className="hint"><strong>Independent invoice matching</strong><small>Receive goods, match the supplier invoice and have a second person approve it before requesting payment.</small></div>}
      {sale && (
        <Field
          title="Sales agent (optional)"
          name="agent"
          options={[
            ['', 'Store counter'],
            ...db.agents.filter((x) => x.active).map((x) => [x.id, x.name + ' · ' + x.areas.join(', ')]),
          ]}
        />
      )}
      <Pick
        products={db.products.filter((p) => sellable(p) && !lines.some((l) => l.id === p.id))}
        onPick={(p) => set([...lines, make(p)])}
      />
      {lines.map((l) => (
        <div className="edit-line" key={l.id}>
          <Photo p={item(db, l.id)} />
          {purchase && unitOptions(db,l.id,dateKey()).length>0 && <Field
            title="Order unit" value={l.unit||''}
            options={[[ '', 'Single tyre' ], ...unitOptions(db,l.id,dateKey()).map(t=>[t.id,t.values.label+' × '+t.values.factor])]}
            onChange={e=>{
              const t=unitOptions(db,l.id,dateKey()).find(x=>x.id===e.target.value)
              modify(l.id,{unit:t?.id,factor:Number(t?.values.factor||1),packs:1,qty:Number(t?.values.factor||1)})
            }}/>}
          <Field
            title={l.unit ? "Packs · "+l.qty+" tyres" : "Qty"}
            type="number"
            required
            min="1"
            max={sale ? stock(item(db, l.id)) : 999}
            value={l.unit ? l.packs : l.qty}
            onChange={(e) => modify(l.id, l.unit ? {packs:e.target.value,qty:Number(e.target.value)*l.factor} : { qty: e.target.value })}
          />
          <Field
            title={purchase ? 'Unit cost' : 'Unit price'}
            type="number"
            min="1"
            required
            value={l.price}
            onChange={(e) => modify(l.id, { price: e.target.value })}
          />
          <button
            type="button"
            className="icon error"
            aria-label="Remove line"
            onClick={() => set(lines.filter((x) => x.id !== l.id))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <Field title="Notes" name="note" placeholder="Optional terms or instructions" maxLength={260} />
      <div className="between">
        <strong>Merchandise</strong>
        <b>{money(invoice.base)}</b>
      </div>
      <Charges invoice={invoice} />
      <div className="between">
        <strong>Total (LKR)</strong>
        <h2>{money(invoice.grand)}</h2>
      </div>
    </Form>
  )
}
export function showDoc(show, id) {
  show('Document ' + id, <Document id={id} />, true)
}
function Action({ d, type }) {
  const { run, show, db } = useApp()
  const [qty, set] = useState({})
  const transfer = type === 'paySale' && isTransferOrder(d)
  const receive = type === 'receive',
    conversion = type === 'convert'
  return (
    <Form
      button={
        receive
          ? 'Receive stock'
          : conversion
            ? 'Create invoice'
            : transfer
              ? 'Confirm bank receipt'
              : 'Record payment'
      }
      submit={(data) => run({ id: d.id, type, ...data, receipt: qty }, null, (ref) => showDoc(show, ref))}
    >
      <div className="between">
        <strong>
          {d.id} · {d.name}
        </strong>
        <b>{money(openBalance(d) || d.total)}</b>
      </div>
      {receive ? (
        <>
          <Field
            title="Receive into"
            name="place"
            options={[
              ['depot', 'Warehouse'],
              ['shop', 'Showroom'],
            ]}
          />
          <Field title="Batch code (blank for automatic)" name="code" maxLength="48" />
          <LotFields po />
          {d.lines
            .filter((l) => l.received < l.qty)
            .map((l) => (
              <Field
                key={l.id}
                title={l.label + ' · ' + (l.qty - l.received) + ' due'}
                type="number"
                min="0"
                required
                max={l.qty - l.received}
                placeholder="0"
                value={qty[l.id] ?? 0}
                onChange={(e) => set({ ...qty, [l.id]: e.target.value })}
              />
            ))}
        </>
      ) : (
        <>
          {transfer ? (
            <>
              <p className="hint">
                Check the received amount against bank reference {d.bankReference}. Only record cleared funds.
              </p>
              <input type="hidden" name="method" value="Bank transfer" />
            </>
          ) : (
            <Payment account={conversion} purchase={type === 'payPO'} party={d.party} amount={d.total} />
          )}
          {!conversion && (
            <Field
              title="Amount (LKR)"
              name="amount"
              min="1"
              max={payable(db, d)}
              required
              type="number"
              defaultValue={payable(db, d)}
            />
          )}
        </>
      )}
    </Form>
  )
}
function PickupCredit({ d }) {
  const { db, run, show } = useApp()
  const balance = openBalance(d)
  const available = terms(db, d.party, dateKey()).available
  return (
    <Form
      button="Approve credit"
      disabled={balance > available}
      submit={({ reason }) =>
        run({ type: 'pickupCredit', id: d.id, balance, reason }, null, (id) => showDoc(show, id))
      }
    >
      <strong>
        {d.id} · {d.name}
      </strong>
      <CreditInfo party={d.party} amount={balance} />
      <p>Only the unpaid balance moves to credit. No payment is posted. Confirm collection separately.</p>
      <Field title="Reason for credit" name="reason" required maxLength={180} />
    </Form>
  )
}
export function ReturnForm({ d }) {
  const { db, user, run } = useApp()
  const lines = d.lines.filter((l) => unitsLeft(db, d, l) > 0)
  const [sku, set] = useState(lines[0]?.id),
    [swap, change] = useState(false)
  const l = lines.find((x) => x.id === sku)
  if (!l) return <p>Every line has already been returned or requested.</p>
  return (
    <Form
      button={tr('Submit request')}
      submit={(data) =>
        run(
          { id: d.id, type: staff(user) ? 'return' : 'request', sku, ...data },
          'Return submitted for review',
        )
      }
    >
      <Field
        title={tr('Item')}
        value={sku}
        options={lines.map((x) => [x.id, x.label])}
        onChange={(e) => set(e.target.value)}
      />
      <Field
        title={tr('Quantity') + ' · ' + unitsLeft(db, d, l) + ' eligible'}
        required
        min="1"
        max={unitsLeft(db, d, l)}
        name="qty"
        type="number"
        defaultValue={1}
      />
      <Field
        title={tr('Resolution')}
        options={(openBalance(d) ? ['Credit outstanding balance'] : ['Refund', 'Exchange']).map((x) => [
          x,
          tr(x),
        ])}
        onChange={(e) => change(e.target.value === 'Exchange')}
      />
      {swap && (
        <Field
          title={tr('Replacement tyre')}
          name="exchange"
          options={db.products
            .filter((p) => p.id !== sku && sellable(p) && stock(p))
            .map((p) => [p.id, label(p) + ' · ' + money(p.price)])}
        />
      )}
      <Field name="reason" title={tr('Reason')} required maxLength={140} />
    </Form>
  )
}
export function Document({ id }) {
  const { db, user, run, show } = useApp()
  const d = db.docs.find((r) => r.id === id)
  if (!canReadDoc(user, d)) return <p>Document unavailable.</p>
  const purchase = d.type === 'Purchase',
    sale = d.type === 'Sale',
    quote = d.type === 'Quote'
  const action = (type, caption, extra = false) => {
    if (!permit(user, type)) return null
    return (
      <button
        className="btn gold"
        onClick={() =>
          extra
            ? show(caption, <Action d={d} type={type} />)
            : run({ id, type }, null, (ref) => showDoc(show, ref))
        }
      >
        {caption}
      </button>
    )
  }
  const blocked = pickupBlock(db, d, dateKey())
  const cancelled = d.status === 'Cancelled',
    canReturn =
      sale &&
      d.status === 'Completed' &&
      (staff(user) || openBalance(d) === 0) &&
      d.lines.some((l) => unitsLeft(db, d, l) > 0)
  const title = quote
    ? 'Quotation'
    : sale
      ? d.online && d.status !== 'Completed'
        ? 'Online order'
        : 'Sales invoice'
      : 'Purchase order'
  const returns = db.returns.filter((r) => r.doc === id)
  return (
    <article className="stack paper">
      <div className="between wrap">
        <Logo />
        <div>
          <h2>{tr(title)}</h2>
          <small>
            {d.id} · {d.date}
          </small>
        </div>
      </div>
      <div className="two">
        <div>
          <strong>{d.issuedParties?.issuer.name ?? db.settings.name}</strong>
          <small>{d.issuedParties?.issuer.address ?? db.settings.address}</small>
          <small>{d.issuedParties?.issuer.phone ?? db.settings.phone}</small>
        </div>
        <div>
          <small>{purchase ? 'Supplier' : tr('Customer')}</small>
          <strong>{d.issuedParties?.party.name ?? d.name}</strong>
          <small>{d.issuedParties?.party.phone ?? d.phone}</small>
          <small>{d.issuedParties?.party.address ?? d.address}</small>
        </div>
      </div>
      <div className="between wrap">
        <div className="row wrap">
          <Badge>{quote && d.status === 'Open' && d.expiry < dateKey() ? 'Expired' : d.status}</Badge>
          {sale && (
            <>
              <Badge>
                {tr(cancelled ? 'Cancelled' : d.paid === d.total ? 'Paid' : d.paid ? 'Partial' : 'Unpaid')}
              </Badge>
              <small>
                {tr(d.delivery)} · {tr(saleTerms(d))}
              </small>
            </>
          )}
        </div>
        {d.expiry && (
          <small>
            {purchase ? 'Expected ' : 'Valid through '}
            {d.expiry}
          </small>
        )}
        {d.source && <small>From {d.source}</small>}
      </div>
      <Grid
        compact
        cols={['Tyre', 'Qty', purchase ? 'Received' : 'Unit price', 'Total'].map((k) => tr(k))}
        rows={d.lines}
        draw={(l) => [
          <span className="wraptext">
            {l.label}
            {l.serials?.length > 0 && <small>Serial · {l.serials.join(', ')}</small>}
            {purchase && <small>{money(l.price)} each</small>}
          </span>,
          l.qty,
          purchase ? l.received : money(l.price),
          money(l.qty * l.price),
        ]}
      />
      {d.delivery === 'Delivery' && !cancelled && (
        <div className="hint">
          {d.area} · {d.route || 'Awaiting assignment'} ·{' '}
          {db.agents.find((x) => x.id === d.agent)?.name || 'Dispatch desk'}
          {canOpen(user.role, 'dispatch') && (
            <a className="link noprint" href="/erp/#dispatch">
              Area deliveries
            </a>
          )}
        </div>
      )}
      {strictPurchase(d) && !cancelled && <div className="hint"><b>Independent invoice matching</b><small>Approved supplier invoices: {money(d.matchedTotal || 0)} · Remaining order commitment is not a payable. Approve matching through Supply desk.</small>{canOpen(user.role, 'sourcing', db) && <a className="link noprint" href="/erp/#sourcing">Supply desk</a>}</div>}
      {d.dueDate && !cancelled && (
        <div className="hint">
          Credit due {d.dueDate} · Balance {money(openBalance(d))}
        </div>
      )}
      {d.pickupApproval && staff(user) && (
        <small>
          Pickup credit · {money(d.pickupApproval.balance)} approved by {d.pickupApproval.user}
          {' on '}
          {d.pickupApproval.day} · {d.pickupApproval.reason}
        </small>
      )}
      {blocked && staff(user) && (
        <div className="hint" role="status">
          <b>Pickup on hold · {money(openBalance(d))}</b>
          <small>
            {payable(db, d) < openBalance(d) ? 'Resolve the pending cheque before pickup.' : blocked}
          </small>
        </div>
      )}
      {d.bankReference && (
        <p>
          Transfer reference · {d.bankReference} ·{' '}
          {cancelled ? 'Cancelled' : awaitingTransfer(d) ? 'Awaiting verification' : 'Settled'}
        </p>
      )}
      {purchase && d.lines.filter(l=>l.packaging).map(l=><small key={l.id}>{l.label} · {l.packaging.packs} {l.packaging.name} × {l.packaging.factor} tyres</small>)}
      {d.note && <p>{d.note}</p>}
      {d.fee > 0 && (
        <div className="between">
          {tr('Delivery')} <b>{money(d.fee)}</b>
        </div>
      )}
      <div className="between">
        <b>{tr('Merchandise')}</b>
        <b>{money(d.bill?.base ?? d.total - d.fee)}</b>
      </div>
      <Charges invoice={d.bill} />
      {d.gift && <p>Gift card · {money(d.gift.amount)}</p>}
      <div className="between">
        <b>{tr('Total')}</b>
        <h2>{money(d.total)}</h2>
      </div>
      {!quote && !cancelled && (
        <div className="between wrap">
          <span>
            {tr('Paid')} {money(d.paid - (d.returnCredit || 0))}
          </span>
          {!!d.returnCredit && <span>Credit {money(d.returnCredit)}</span>}
          <strong>
            {tr('Balance')} {money(openBalance(d))}
          </strong>
        </div>
      )}
      {d.shift &&
        db.cash
          .filter((c) => c.ref === d.id && c.category === 'Sales')
          .map((c) => (
            <div className="between" key={c.id}>
              <span>{c.method}</span>
              <b>{money(c.amount)}</b>
            </div>
          ))}
      {db.cheques
        .filter((c) => c.doc === d.id)
        .map((c) => (
          <div className="hint" key={c.id}>
            Cheque {c.code} · {c.bank} · {money(c.amount)} · {c.due} · {c.status}
          </div>
        ))}
      {returns.map((r) => (
        <div className="row wrap" key={r.id}>
          {r.id} · {r.qty} × {r.label}
          {!!r.serials?.length && <small>Returned · {r.serials.join(', ')}</small>}
          <Badge>{r.status}</Badge>
          {r.status === 'Approved' && <b>Adjustment {money(r.delta)}</b>}
        </div>
      ))}
      <small>HMTP demo · Sample document only. No payment or order has been sent to the shop.</small>
      <div className="row wrap end noprint">
        <Print />
        <span>
          {d.pickupDay} {d.pickupTime}
        </span>
        {quote && d.invoice && (
          <button className="btn" onClick={() => showDoc(show, d.invoice)}>
            View invoice
          </button>
        )}
        {quote && d.status === 'Open' && (
          <>
            {action('void', 'Cancel quote')}
            {d.expiry >= dateKey() && action('convert', 'Convert to sale', true)}
          </>
        )}
        {purchase && ['Ordered', 'Draft'].includes(d.status) && action('cancelPO', 'Cancel PO')}
        {purchase && d.status === 'Draft' && action('order', 'Place purchase order')}
        {purchase && ['Ordered', 'Partial'].includes(d.status) && action('receive', 'Receive goods', true)}
        {sale && ['Placed', 'Confirmed', 'Ready'].includes(d.status) && (
          <>
            {staff(user)
              ? d.route !== 'On road' && action('void', 'Cancel order')
              : d.status === 'Placed' && action('cancelOrder', 'Cancel order')}
            {permit(user, 'pickupCredit') && canConvertPickup(db, d) && payable(db, d) === openBalance(d) && (
              <button className="btn" onClick={() => show('Move balance to credit', <PickupCredit d={d} />)}>
                Approve pickup credit
              </button>
            )}
            {!blocked &&
              !(d.delivery === 'Delivery' && d.status === 'Ready') &&
              action('fulfil', 'Mark ' + stages[stages.indexOf(d.status) + 1].toLowerCase())}
          </>
        )}
        {(sale || purchasePayable(d)) &&
          payable(db, d) > 0 &&
          (isTransferOrder(d)
            ? canVerifyTransfer(user) && action('paySale', 'Verify bank transfer', true)
            : strictPurchase(d) ? <span className="hint">Request, approve and record this payment in Supply desk → Supplier payment approvals.</span> : action(purchase ? 'payPO' : 'paySale', 'Record payment', true))}
        {canReturn && (permit(user, 'return') || permit(user, 'request')) && (
          <button className="btn" onClick={() => show('Return or exchange', <ReturnForm d={d} />)}>
            {tr('Return or exchange')}
          </button>
        )}
      </div>
    </article>
  )
}
export function DocButton({ d }) {
  const { show } = useApp()
  return (
    <button className="link" onClick={() => showDoc(show, d.id)}>
      <FileText />
      {d.id}
    </button>
  )
}
