import { availableGifts } from '../../domain/operations/commerce.ts'
import { purchaseLiability, purchasePayable } from '../../domain/rules/purchaseMatching.js'
import { free, priceFor } from './crm.js'
import React, { useState } from 'react'
import { ScanLine, Trash2 } from 'lucide-react'
import {
  Act,
  Desk,
  Table,
  Metrics,
  Picker,
  Button,
  Field,
  useApp,
  records,
  money,
  num,
  note,
  dateKey,
} from './kit'
import { effectiveTaxes, bill } from '../billing.js'
import { Pick, showDoc, Charges } from '../Documents'
import { item, sellable, label } from '../domain.js'
import { total } from './core'
import { drawer, expectedCash, unmatched, collections, handed, supplierLedger } from './counter.js'
const openTill = <Act op="Open till" primary fields={[num('float', 'Opening cash · LKR', 0)]} />
export function POS() {
  const { db, user, run, notify, show, close } = useApp()
  const [party, setParty] = useState(db.customers[0]?.id),
    [cart, set] = useState([]),
    [pay, tender] = useState({}),
    [hold, resume] = useState('')
  const till = drawer(db, user.id),
    methods = db.tenders.counter.filter((m) => ['Cash', 'Bank transfer', 'Card demo'].includes(m))
  const [credit, trade] = useState('')
  const credits = records(db, 'buyback').filter((x) => x.party === party && x.status === 'Available')
  const buyback = credits.find((c) => c.id === credit)
  const lines = cart.map((l) => ({ ...l, price: priceFor(db, item(db, l.id), party, dateKey()) })),
    invoice = bill(lines, effectiveTaxes(db, dateKey()), false, buyback?.value || 0)
  const [giftID, setGift] = useState('')
  const cards = availableGifts(db,party,dateKey())
  const card = cards.find(x=>x.id===giftID)
  const giftAmount = Math.min(card?.balance || 0, invoice.grand)
  const left = invoice.grand - giftAmount - total(Object.values(pay), Number)
  const available = (p) => Math.max(0, free(db, p, dateKey(), party))
  const products = db.products
    .filter((p) => sellable(p) && available(p) > 0)
    .map((p) => ({ ...p, shop: available(p), depot: 0 }))
  const holds = records(db, 'hold').filter(
    (x) => x.status === 'Held' && (x.user === user.id || user.role === 'Manager'),
  )
  function reset() {
    set([])
    resume('')
    trade('')
    setGift('')
    tender({})
  }
  function change(p, n, serial) {
    const scanned = cart.find((l) => l.id === p.id)?.scanned?.slice(0, n) || []
    if (serial) {
      if (scanned.includes(serial)) return notify('Serial already scanned.', true)
      scanned.push(serial)
    }
    if (!Number.isInteger(n) || n < 0 || n > available(item(db, p.id)))
      return notify('Check available stock.', true)
    set([...cart.filter((l) => l.id !== p.id), ...(n ? [{ id: p.id, qty: n, scanned }] : [])])
    tender({})
  }
  const add = (p, serial) => change(p, (cart.find((l) => l.id === p.id)?.qty || 0) + 1, serial)
  return (
    <Desk
      title="Point of sale"
      note={
        till
          ? 'Register ' + till.id + ' · ' + user.name
          : 'Open a till to take payments. Held bills keep their items without reserving stock.'
      }
      actions={
        till ? (
          <a className="btn" href="#tills">
            View till
          </a>
        ) : (
          openTill
        )
      }
    >
      <div className="op-layout">
        <div className="panel stack">
          <h2>Find tyres</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const input = e.currentTarget.elements.scan
              const code = input.value.trim().toLowerCase()
              const unit = records(db, 'unit').find(
                (x) => x.status === 'In stock' && x.serial.toLowerCase() === code,
              )
              const results = products.filter((x) =>
                unit
                  ? unit.sku === x.id
                  : [x.id, x.barcode, x.code].some((v) => v && v.toLowerCase() === code),
              )
              if (results.length > 1) {
                input.value = ''
                return show(
                  'Choose the tyre size',
                  <div className="stack">
                    {results.map((p) => (
                      <button
                        className="btn"
                        key={p.id}
                        onClick={() => {
                          add(p)
                          close()
                        }}
                      >
                        {label(p)} · {p.id}
                      </button>
                    ))}
                  </div>,
                )
              }
              const p = results[0]
              if (p) {
                add(p, unit?.serial)
                input.value = ''
              } else notify('No in-stock tyre matches this code.', true)
            }}
            className="row"
          >
            <ScanLine />
            <input name="scan" aria-label="Scan code" placeholder="Scan serial, barcode or SKU" required />
            <button className="btn dark">Add</button>
          </form>
          <Pick products={products} onPick={add} />
        </div>
        <div className="stack panel">
          <div className="between">
            <h2>{hold || 'Current bill'}</h2>
            <Button onClick={reset}>Clear</Button>
          </div>
          <Picker
            title="Customer"
            rows={db.customers}
            value={party}
            set={(v) => {
              setParty(v)
              setGift('')
              trade('')
              tender({})
            }}
          />
          {!cart.length && <p>Scan or select a tyre to start.</p>}
          {lines.map((l) => {
            const p = item(db, l.id)
            return (
              <div key={l.id} className="stack op-detail">
                <b>{label(p)}</b>
                {l.scanned?.length > 0 && <small>{l.scanned.join(', ')}</small>}
                <div className="between wrap">
                  <div className="row">
                    <Button onClick={() => change(p, l.qty - 1)}>−</Button>
                    {l.qty}
                    <Button onClick={() => add(p)}>+</Button>
                  </div>
                  <strong>{money(l.price * l.qty)}</strong>
                  <button className="icon" aria-label={'Remove ' + label(p)} onClick={() => change(p, 0)}>
                    <Trash2 />
                  </button>
                </div>
              </div>
            )
          })}
          {!!credits.length && (
            <Picker
              title="Trade-in"
              rows={credits}
              value={buyback?.id}
              set={(v) => {
                trade(v)
                tender({})
              }}
              all="No trade-in"
              format={(r) => r.serial + ' · ' + money(r.value)}
            />
          )}
          {!!cards.length && <Picker title="Gift card" rows={cards} value={card?.id} set={id=>{setGift(id);tender({})}} all="No gift card" format={c=>c.reference+' · '+money(c.balance)} />}
          {!!giftAmount && <div className="between"><span>Gift tender</span><strong>{money(giftAmount)}</strong></div>}
          <Charges invoice={invoice} />
          <div className="between">
            <h2>Total</h2>
            <h2>{money(invoice.grand)}</h2>
          </div>
          {methods.map((m) => (
            <div className="op-filter" key={m}>
              <Field
                title={m}
                type="number"
                min="0"
                value={pay[m] ?? ''}
                onChange={(e) => tender({ ...pay, [m]: e.target.value })}
              />
              <Button onClick={() => tender({ ...pay, [m]: Math.max(0, left + Number(pay[m] || 0)) })}>
                Fill balance
              </Button>
            </div>
          ))}
          <div className="between">
            <span>Remaining</span>
            <strong>{money(left)}</strong>
          </div>
          <div className="row wrap">
            <Button
              disabled={!cart.length || !!hold}
              onClick={() => run({ type: 'operation', op: 'Hold bill', party, lines }, 'Bill held', reset)}
            >
              Hold bill
            </Button>
            <Button
              primary
              disabled={!till || !cart.length || left !== 0 || invoice.grand <= 0}
              onClick={() =>
                run(
                  {
                    type: 'operation',
                    op: 'POS sale',
                    buyback: buyback?.id,
                    gift:card?.id, giftAmount,
                    lines,
                    party,
                    hold,
                    payments: pay,
                  },
                  null,
                  (id) => {
                    reset()
                    showDoc(show, id)
                  },
                  reset,
                )
              }
            >
              Complete sale
            </Button>
          </div>
        </div>
      </div>
      <h2>Held bills</h2>
      <Table
        headers="Bill|Customer|Items|Cashier"
        rows={holds.map((h) => [
          h.id,
          db.customers.find((x) => x.id === h.party)?.name,
          total(h.lines, 'qty'),
          h.user,
        ])}
        actions={([id]) => (
          <>
            <Button
              disabled={!!cart.length}
              onClick={() => {
                const h = holds.find((x) => x.id === id)
                set(h.lines)
                resume(id)
                setParty(h.party)
                tender({})
              }}
            >
              Resume
            </Button>
            <Act op="Discard bill" params={{ id }} disabled={id === hold} />
          </>
        )}
      />
    </Desk>
  )
}
export function Tills() {
  const { db, user } = useApp(),
    [tab, set] = useState('Cash registers'),
    till = drawer(db, user.id),
    expected = till ? expectedCash(db, till) : 0
  const shifts = records(db, 'shift').filter((s) => user.role !== 'Sales' || s.user === user.id)
  const all = collections(db),
    pending = total(all, (c) => c.amount - handed(db, c.id))
  return (
    <Desk
      title="Cash control"
      note="Reconcile register counts and handovers separately from sales receipts."
      tabs={user.role === 'Sales' ? null : ['Cash registers', 'Delivery settlement', 'Front desk']}
      active={tab}
      onTab={set}
      actions={
        user.role !== 'Accounts' &&
        tab === 'Cash registers' &&
        (till ? (
          <Act
            op="Close till"
            primary
            params={{ id: till.id }}
            fields={[
              num('counted', 'Cash counted'),
              ['note', 'Reason for variance', 'text', '', { optional: true }],
            ]}
          />
        ) : (
          openTill
        ))
      }
    >
      {tab === 'Front desk' ? (
        <>
          <Metrics
            items={[
              [
                'Net at front desk today',
                money(
                  total(
                    db.cash.filter((c) => c.date === dateKey() && c.desk === 'Front desk'),
                    'amount',
                  ),
                ),
              ],
            ]}
          />
          <Table
            headers="Date|Receipt|Desk|Operator|Amount|Document"
            rows={db.cash
              .filter((c) => c.method === 'Cash' && !c.shift && !c.note?.startsWith('Collected on delivery'))
              .map((c) => [c.date, c.id, c.desk || 'Unassigned · review', c.user, money(c.amount), c.ref])}
          />
        </>
      ) : tab === 'Cash registers' ? (
        <>
          <Metrics
            items={[
              [
                till ? 'My expected cash' : 'Open registers',
                till ? money(expected) : shifts.filter((s) => s.status === 'Open').length,
              ],
              ['Awaiting review', shifts.filter((s) => s.status === 'Pending').length],
              ['Net variance', money(total(shifts, (s) => (s.counted == null ? 0 : s.counted - s.expected)))],
            ]}
          />
          <Table
            headers="Shift|Date|Cashier|Float|Expected|Counted|Variance|Status"
            rows={shifts.map((s) => [
              s.id,
              s.date,
              s.user,
              money(s.float),
              money(s.expected ?? expectedCash(db, s)),
              s.counted == null ? '—' : money(s.counted),
              s.counted == null ? '—' : money(s.counted - s.expected),
              s.status,
            ])}
            actions={([id, , , , , , , status]) =>
              status === 'Pending' && user.role === 'Manager' ? (
                <Act
                  op="Accept variance"
                  params={{ id }}
                  info={<p>{shifts.find((x) => x.id === id).note}</p>}
                />
              ) : null
            }
          />
          <h2>Cash movements</h2>
          <Table
            headers="Shift|Date|Transaction|Reference|Amount"
            rows={db.cash
              .filter((c) => shifts.some((s) => s.id === c.shift))
              .map((c) => [c.shift, c.date, c.id, c.ref, money(c.amount)])}
          />
        </>
      ) : (
        <>
          <Metrics
            items={[
              ['Still with agents', money(pending)],
              ['Collected', money(total(all, 'amount'))],
              ['Received by cashier', money(total(records(db, 'handover'), 'amount'))],
            ]}
          />
          <Table
            headers="Receipt|Day|Agent|Invoice|Collected|Remaining"
            rows={all.map((c) => [
              c.id,
              c.date,
              db.agents.find((x) => x.id === db.docs.find((d) => d.id === c.ref)?.agent)?.name,
              c.ref,
              money(c.amount),
              money(c.amount - handed(db, c.id)),
            ])}
            actions={([id]) => {
              const due = all.find((x) => x.id === id).amount - handed(db, id)
              return due > 0 ? (
                <Act
                  op="Receive COD"
                  params={{ id }}
                  fields={[num('amount', 'Cash handed over', due, 1, due), note('Handover reference')]}
                />
              ) : (
                'Settled'
              )
            }}
          />
          <h2>Handover log</h2>
          <Table
            headers="Day|Agent|Invoice|Cashier|Amount|Reference"
            rows={records(db, 'handover').map((x) => [
              x.date,
              x.agent,
              x.ref,
              x.user,
              money(x.amount),
              x.note,
            ])}
          />
        </>
      )}
    </Desk>
  )
}
function ImportStatement() {
  const { db, run, notify } = useApp(),
    [csv, set] = useState('')
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          { type: 'operation', op: 'Import statement', account: e.currentTarget.elements.account.value, csv },
          'Statement imported',
        )
      }}
    >
      <Field
        name="account"
        title="Bank account"
        options={['Main', ...records(db, 'bankAccount').map((x) => [x.id, x.name])]}
      />
      <p>
        Use date, reference and signed LKR. Exact receipt or invoice references match automatically when date
        and amount agree.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        aria-label="Bank CSV"
        onChange={async (e) => {
          const f = e.target.files[0]
          if (f && f.size < 150000) set(await f.text())
          else notify('Select a CSV under 150 KB.', true)
        }}
      />
      <Field title="Paste CSV">
        <textarea
          rows="6"
          value={csv}
          onChange={(e) => set(e.target.value)}
          required
          placeholder={dateKey() + ',BANK-099,5400'}
        />
      </Field>
      <button className="btn gold">Import statement</button>
    </form>
  )
}
export function Bank() {
  const { db, show } = useApp(),
    rows = records(db, 'bank'),
    book = unmatched(db)
  return (
    <Desk
      title="Bank reconciliation"
      note="Match cleared payments to statement rows. Matching leaves the cash book unchanged."
      actions={
        <Button primary onClick={() => show('Import bank statement', <ImportStatement />)}>
          Import CSV
        </Button>
      }
    >
      <Metrics
        items={[
          ['Unmatched rows', rows.filter((r) => !r.tx).length],
          ['Matched', rows.filter((r) => r.tx).length],
          ['Unmatched book entries', book.length],
        ]}
      />
      <Table
        headers="Row|Account|Bank reference|Date|Amount|Book entry"
        rows={rows.map((r) => [
          r.id,
          r.account || 'Main',
          r.reference,
          r.posted,
          money(r.amount),
          r.tx || 'Unmatched',
        ])}
        actions={([ref]) => {
          const r = rows.find((x) => x.id === ref),
            opts = book.filter((c) => c.amount === r.amount)
          return r.tx ? (
            r.group ? (
              <small>Grouped</small>
            ) : (
              <Act op="Undo match" params={{ id: r.id }} />
            )
          ) : (
            <Act
              op="Match bank row"
              params={{ id: r.id }}
              disabled={!opts.length}
              fields={[['tx', 'Equal amount', opts.map((x) => [x.id, [x.date, x.id, x.ref].join(' · ')])]]}
            />
          )
        }}
      />
      <h2>Unmatched book entries</h2>
      <Table
        headers="Date|ID|Document|Method|Signed LKR"
        rows={book.map((c) => [c.date, c.id, c.ref, c.method, c.amount])}
      />
    </Desk>
  )
}
export function Suppliers() {
  const { db, show } = useApp(),
    [party, set] = useState(db.suppliers[0]?.id)
  const rows = supplierLedger(db, party),
    orders = db.docs.filter((x) => x.party === party && purchasePayable(x))
  const lots = db.batches.filter(
    (b) => b.shop + b.depot && orders.some((d) => d.id === b.ref && d.status === 'Received' && purchaseLiability(d) > d.paid),
  )
  return (
    <Desk
      title="Supplier ledger"
      note="Full-receipt purchases recognize liability on receipt; strict purchases recognize independently approved supplier invoices. Returns offset the recognized balance."
      actions={
        <Act
          op="Supplier return"
          disabled={!lots.length}
          fields={[
            [
              'batch',
              'Purchase batch',
              lots.map((b) => [b.id, b.ref + ' · ' + b.code + ' · ' + label(item(db, b.sku))]),
            ],
            [
              'place',
              'Location',
              [
                ['depot', 'Warehouse'],
                ['shop', 'Showroom'],
              ],
            ],
            num('qty', 'Quantity', 1, 1),
            ['reason', 'Reason'],
          ]}
        />
      }
    >
      <Picker title="Supplier" rows={db.suppliers} value={party} set={set} />
      <Metrics
        items={[
          ['Payable', money(rows.at(-1)?.balance || 0)],
          ['Recognized purchases', money(total(orders, purchaseLiability))],
          ['Payments & returns', money(total(orders, 'paid'))],
        ]}
      />
      <Table
        headers="Reference|Date|Entry|Purchase|Credit|Running payable"
        rows={rows.map((r) => [
          r.ref,
          r.date,
          r.label,
          r.amount > 0 ? money(r.amount) : '—',
          r.amount < 0 ? money(-r.amount) : '—',
          money(r.balance),
        ])}
        actions={([ref]) => <Button onClick={() => showDoc(show, ref)}>Open PO</Button>}
      />
    </Desk>
  )
}
