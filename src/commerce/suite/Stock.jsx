import { Life } from './Life'
import React, { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Act,
  Desk,
  Table,
  Metrics,
  Picker,
  Button,
  Field,
  Form,
  useApp,
  records,
  money,
  num,
  note,
  dateKey,
  select,
  label,
  Print,
} from './kit'
import { item } from '../domain.js'
import { days, total } from './core'
import { landed, currentUnits } from './stock'
const lotName = (db, b) => b.code + ' · ' + label(item(db, b.sku))
export function PhotoField({ set }) {
  const { notify } = useApp()
  return (
    <Field
      title="Photo · up to 200 KB"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      onChange={(e) => {
        const f = e.target.files[0]
        set('')
        if (!f) return
        if (f.size > 200000) {
          e.target.value = ''
          return notify('Use an image under 200 KB.', true)
        }
        const r = new FileReader()
        r.onload = () => set(r.result)
        r.readAsDataURL(f)
      }}
    />
  )
}
export function Passport({ id }) {
  const { db, user } = useApp(),
    x = records(db, 'unit').find((u) => u.id === id),
    lot = db.batches.find((b) => b.id === x?.batch)
  if (!x || (user.role === 'Customer' && user.id !== x.party)) return <p>Passport unavailable</p>
  const supplier =
    db.docs.find((d) => d.id === lot.ref)?.name ||
    db.suppliers.find((s) => s.id === records(db, 'import').find((r) => r.id === lot.ref)?.supplier)?.name
  return (
    <div className="stack">
      <div className="between wrap">
        <div>
          <h2>{x.serial}</h2>
          <p>{label(item(db, x.sku))}</p>
          <p>
            {x.status} · DOT {x.dot}
          </p>
        </div>
        <QRCodeSVG value={x.serial} size={128} marginSize={2} title={'Scan ' + x.serial} />
      </div>
      <div className="op-detail">
        Produced week of {x.made} · Lot {lot.code} {user.role !== 'Customer' && supplier && ' · ' + supplier}
        <p>
          {x.invoice || 'Awaiting sale'} ·{' '}
          {x.until ? 'Warranty through ' + x.until : x.warranty + ' warranty days'}
        </p>
      </div>
      {records(db, 'claim')
        .filter((c) => c.unit === id)
        .map((c) => (
          <p key={c.id}>
            {c.id} · {c.status} · {c.note}
          </p>
        ))}
      <Life unit={x} />
      <Print />
    </div>
  )
}
function Register() {
  const { db, run } = useApp()
  const [sale, choose] = useState('')
  const docs = db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed')
  const lots = db.batches.filter((b) =>
    sale
      ? docs.find((d) => d.id === sale)?.lines.some((l) => l.parts?.some((p) => p.batch === b.id))
      : b.shop + b.depot > currentUnits(db, b.id).length,
  )
  return (
    <Form
      button="Register serial"
      disabled={!lots.length}
      submit={(data) =>
        run({ ...data, type: 'operation', op: 'Register serial', invoice: sale }, 'Passport created')
      }
    >
      <Picker
        title="Link to"
        value={sale}
        rows={docs}
        set={choose}
        all="Available stock"
        format={(x) => x.id + ' · ' + x.name}
      />
      <Field
        title="Batch and tyre"
        name="batch"
        key={sale}
        options={lots.map((b) => [b.id, lotName(db, b)])}
        required
      />
      <Field title="Serial number" name="serial" required />
      <Field title="DOT week and year" placeholder="1225" name="dot" required />
      <Field
        title="Warranty days from sale"
        name="warranty"
        type="number"
        min="0"
        max="3650"
        defaultValue="365"
        required
      />
    </Form>
  )
}
export function Serials() {
  const { db, user, show } = useApp(),
    units = records(db, 'unit'),
    can = user.role !== 'Sales'
  return (
    <Desk
      title="Tyre passports"
      note="Register a warehouse tyre or link a delivered invoice. Scan the serial into search to open its history."
      actions={
        can && (
          <Button primary onClick={() => show('Register tyre', <Register />)}>
            Register serial
          </Button>
        )
      }
    >
      <Metrics
        items={[
          ['Registered', units.length],
          ['In stock', units.filter((x) => x.status === 'In stock').length],
          ['Issued', units.filter((x) => x.status === 'Issued').length],
        ]}
      />
      <Table
        headers="Serial|Tyre|DOT|Batch|Invoice|Warranty until|Status"
        rows={units.map((x) => [
          x.serial,
          label(item(db, x.sku)),
          x.dot,
          db.batches.find((b) => b.id === x.batch).code,
          x.invoice || '—',
          x.until || '—',
          x.status,
        ])}
        actions={([s]) => {
          const x = units.find((x) => x.serial === s)
          return (
            <>
              <Button onClick={() => show('Tyre passport', <Passport id={x.id} />)}>View QR</Button>
              {can && x.status === 'In stock' && (
                <Act op="Retire tag" params={{ id: x.id }} fields={[note()]} />
              )}
            </>
          )
        }}
      />
      {!units.length && (
        <p className="op-detail">
          For a sample passport, choose Register serial, select a completed sale, enter a unique serial and
          the DOT code 1225.
        </p>
      )}
    </Desk>
  )
}
function Import() {
  const { db, run } = useApp(),
    [values, set] = useState({ qty: 1, foreign: 100, fx: 300, freight: 0, duty: 0, clearing: 0 })
  let result
  try {
    result = landed(values)
  } catch {}
  return (
    <Form
      button="Receive and pay"
      disabled={!result}
      submit={(data) =>
        run({ ...data, type: 'operation', op: 'Receive import' }, 'Import posted to inventory and bank')
      }
    >
      <Field
        title="Tyre"
        name="sku"
        options={db.products.filter((p) => !p.verify).map((p) => [p.id, label(p)])}
      />
      <Field title="Supplier" name="supplier" options={db.suppliers.map((p) => [p.id, p.name])} />
      <Field title="Batch code" name="code" required />
      <Field title="Currency" name="currency" options={['USD', 'EUR', 'INR', 'CNY', 'GBP', 'JPY']} />
      <div className="two">
        {Object.entries({
          qty: 'Units',
          foreign: 'Foreign price per tyre',
          fx: 'LKR per currency unit',
          freight: 'Freight · LKR',
          duty: 'Duty · LKR',
          clearing: 'Clearing · LKR',
        }).map(([k, v]) => (
          <Field
            key={k}
            title={v}
            name={k}
            value={values[k]}
            onChange={(e) => set({ ...values, [k]: e.target.value })}
            type="number"
            step={['fx', 'foreign'].includes(k) ? '.0001' : '1'}
            min="0"
            required
          />
        ))}
      </div>
      <div className="op-detail">
        {result
          ? money(result.cost) +
            ' each · ' +
            money(result.value) +
            ' from bank · rounding ' +
            money(result.rounding)
          : 'Enter valid costs'}
      </div>
      <small>Standalone prepaid shipment to warehouse. Do not enter the same purchase in Procurement.</small>
    </Form>
  )
}
function Count() {
  const { db, run, notify } = useApp(),
    products = db.products.filter((p) => !p.verify)
  const scanned = React.useRef(new Set())
  const [sku, set] = useState(products[0]?.id),
    [count, change] = useState(0)
  return (
    <Form
      button="Submit count"
      submit={(data) => run({ ...data, sku, type: 'operation', op: 'Submit count' }, 'Count recorded')}
    >
      <Picker
        title="Tyre"
        rows={products}
        format={label}
        value={sku}
        set={(v) => {
          set(v)
          scanned.current.clear()
          change(0)
        }}
      />
      <Field
        title="Location"
        name="place"
        options={locations}
        onChange={() => {
          scanned.current.clear()
          change(0)
        }}
      />
      <Field
        title="Scan a SKU or a serial, then press Enter"
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          const code = e.target.value.trim().toUpperCase()
          e.target.value = ''
          const unit = records(db, 'unit').find((x) => x.serial === code && x.status === 'In stock')
          if (
            !code ||
            !(unit?.sku === sku || [sku, item(db, sku).code].some((v) => v?.toUpperCase() === code))
          )
            return notify('Scan a code for the selected tyre.', true)
          if (unit && scanned.current.has(unit.id))
            return notify('This serial has already been counted.', true)
          if (unit) scanned.current.add(unit.id)
          change((n) => Number(n) + 1)
        }}
      />
      <Field
        title="Physical count"
        name="count"
        value={count}
        onChange={(e) => change(e.target.value)}
        type="number"
        min="0"
        required
      />
      <Field title="Count reference" name="note" required />
    </Form>
  )
}
const locations = [
  ['shop', 'Showroom'],
  ['depot', 'Warehouse'],
]
export function CountDecision({ id }) {
  return (
    <>
      <Act
        op="Review count"
        params={{ id, approve: true }}
        info={<p>Apply this variance to available stock?</p>}
      >
        Approve
      </Act>
      <Act op="Review count" params={{ id, approve: false }}>
        Reject
      </Act>
    </>
  )
}
function InspectReturn({ id }) {
  const { db, run } = useApp()
  const [outcome, choose] = useState('')
  const r = db.returns.find((x) => x.id === id)
  if (r?.inspection?.status !== 'Quarantined') return <p>This return has already been inspected.</p>
  return (
    <Form
      button="Confirm inspection"
      disabled={!outcome}
      submit={(data) =>
        run(
          {
            ...data,
            type: 'operation',
            op: 'Inspect return',
            id,
            outcome,
          },
          'Inspection saved',
        )
      }
    >
      <strong>
        {r.id} · {r.qty} × {r.label}
      </strong>
      <small>
        {r.doc} · {r.reason} · {money(r.returnCost)} original cost
      </small>
      {!!r.serials.length && <p>Serials · {r.serials.join(', ')}</p>}
      <Field
        title="Decision for all tyres in this return"
        required
        value={outcome}
        onChange={(e) => choose(e.target.value)}
        options={[
          ['', 'Choose a decision'],
          ['Released', 'Release to selling stock'],
          ['Supplier dispatch', 'Send to supplier'],
          ['Scrapped', 'Scrap permanently'],
        ]}
      />
      {outcome === 'Released' && (
        <Field
          title="Restock at"
          name="place"
          options={[
            ['shop', 'Showroom'],
            ['depot', 'Warehouse'],
          ]}
        />
      )}
      {outcome === 'Supplier dispatch' && (
        <>
          <Field
            title="Supplier"
            name="supplier"
            required
            options={db.suppliers.map((s) => [s.id, s.name])}
          />
          <Field title="Dispatch reference" name="dispatch" maxLength={70} required />
          <small>Records the handover only. No supplier credit or cash is posted.</small>
        </>
      )}
      {outcome === 'Scrapped' && (
        <p className="hint">These tyres will remain out of inventory. No second stock deduction is made.</p>
      )}
      <Field title="Inspection findings and reason" name="note" required maxLength={200} />
    </Form>
  )
}
function Quarantine({ rows }) {
  const { db, show } = useApp()
  const [history, setHistory] = useState(false)
  return (
    <div className="stack">
      <div className="between wrap">
        <div>
          <h2>{history ? 'Inspection history' : 'Awaiting inspection'}</h2>
          <small>Keep held tyres separate from stock counts, online orders and counter sales.</small>
        </div>
        <Button onClick={() => setHistory(!history)}>{history ? 'Show waiting' : 'Show history'}</Button>
      </div>
      <Table
        name="Return inspections"
        headers="Return|Received|Invoice|Tyre|Qty|Serials|Original cost|Status|Inspection record"
        rows={rows
          .filter((r) => (r.inspection.status !== 'Quarantined') === history)
          .map((r) => {
            const a = r.inspection
            return [
              r.id,
              a.received,
              r.doc,
              r.label,
              r.qty,
              r.serials.join(', ') || 'Untagged',
              money(r.returnCost),
              a.status,
              history
                ? [
                    a.day,
                    a.reviewedBy,
                    a.note,
                    a.place && (a.place === 'shop' ? 'Showroom' : 'Warehouse'),
                    db.suppliers.find((s) => s.id === a.supplier)?.name,
                    a.dispatch,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : r.reason,
            ]
          })}
        actions={
          history
            ? undefined
            : ([id]) => (
                <Button primary onClick={() => show('Inspect return', <InspectReturn id={id} />)}>
                  Inspect
                </Button>
              )
        }
      />
    </div>
  )
}
export function Warehouse() {
  const { db, user, show } = useApp(),
    [tab, set] = useState('Stocktake'),
    counts = records(db, 'count'),
    imports = records(db, 'import'),
    today = dateKey()
  const inspections = db.returns.filter((r) => r.inspection)
  const waiting = inspections.filter((r) => r.inspection.status === 'Quarantined')
  const lots = db.batches
    .filter((b) => b.shop + b.depot > 0)
    .map((b) => [
      lotName(db, b),
      b.date || 'Unknown',
      b.date ? days(b.date, today) : '—',
      b.shop + b.depot,
      money((b.shop + b.depot) * b.cost),
      currentUnits(db, b.id)
        .map((u) => days(u.made, today))
        .sort((a, b) => b - a)[0] ?? '—',
    ])
    .sort((a, b) => (Number(b[2]) || 0) - (Number(a[2]) || 0))
  return (
    <Desk
      title="Stock control"
      note="Count by location, receive prepaid imports and review older lots."
      tabs={['Stocktake', 'Imports', 'Stock ageing', 'Quarantine']}
      active={tab}
      onTab={set}
      actions={
        <>
          <Button onClick={() => show('Receive import', <Import />)}>New import</Button>
          <Button primary onClick={() => show('Physical stocktake', <Count />)}>
            Count stock
          </Button>
        </>
      }
    >
      <Metrics
        items={[
          ['Pending counts', counts.filter((c) => c.status === 'Pending').length],
          ['Import value', money(total(imports, 'value'))],
          ['Lots on hand', lots.length],
          [
            'Quarantined tyres',
            total(waiting, 'qty'),
            money(total(waiting, 'returnCost')) + ' held at original cost',
          ],
        ]}
      />
      {tab === 'Quarantine' ? (
        <Quarantine rows={inspections} />
      ) : tab === 'Stocktake' ? (
        <Table
          headers="Count|Tyre|Location|Book|Actual|Difference|Reference|Status"
          rows={counts.map((x) => [
            x.id,
            label(item(db, x.sku)),
            x.place,
            x.expected,
            x.count,
            x.count - x.expected,
            x.note,
            x.status,
          ])}
          actions={([id, , , , , , , status]) =>
            user.role === 'Manager' && status === 'Pending' && <CountDecision id={id} />
          }
        />
      ) : tab === 'Imports' ? (
        <Table
          headers="Shipment|Date|Batch|Unit price|FX|Charges|Cost per unit|Total"
          rows={imports.map((x) => [
            x.id,
            x.date,
            x.code,
            x.currency + ' ' + x.foreign,
            x.fx,
            money(x.extras),
            money(x.cost),
            money(x.value),
          ])}
        />
      ) : (
        <Table headers="Batch · tyre|Received|Days held|Qty|Value|Oldest DOT age in days" rows={lots} />
      )}
    </Desk>
  )
}
export function NewClaim({ unit }) {
  const { run } = useApp(),
    [photo, set] = useState('')
  return (
    <Form
      button="Open claim"
      submit={(data) => run({ ...data, type: 'operation', op: 'Open claim', unit, photo }, 'Claim submitted')}
    >
      <Field title="Fault description" name="note" required />
      <PhotoField set={set} />
    </Form>
  )
}
export function Claims() {
  const { db, user, show } = useApp(),
    units = records(db, 'unit'),
    claims = records(db, 'claim'),
    issued = units.filter(
      (x) =>
        x.status === 'Issued' &&
        x.until >= dateKey() &&
        x.warranty > 0 &&
        db.docs.find((d) => d.id === x.invoice)?.status === 'Completed',
    ),
    [id, set] = useState('')
  return (
    <Desk
      title="Warranty claims"
      note="Link a fault to its issued serial, inspect it and track supplier recovery."
    >
      <div className="op-filter panel">
        <Picker
          title="Covered serial"
          value={id}
          set={set}
          rows={issued}
          all="Select a delivered tyre"
          format={(x) => x.serial + ' · ' + x.invoice + ' · ' + x.until}
        />
        <Button primary disabled={!id} onClick={() => show('New warranty claim', <NewClaim unit={id} />)}>
          Open claim
        </Button>
        <a className="btn" href="#serials">
          Tyre passports
        </a>
      </div>
      <Table
        headers="Claim|Invoice|Serial|Fault|Inspection|Status|Recovery"
        rows={claims.map((c) => [
          c.id,
          c.invoice,
          units.find((x) => x.id === c.unit).serial,
          c.note,
          c.inspection || '—',
          c.status,
          money(c.recovered || 0),
        ])}
        actions={([id]) => {
          const c = claims.find((c) => c.id === id),
            unit = units.find((x) => x.id === c.unit),
            replacements = units.filter((x) => x.sku === unit.sku && x.status === 'In stock')
          return (
            <>
              <Button
                onClick={() =>
                  show(
                    c.id,
                    <div className="stack">
                      <p>{c.note}</p>
                      {c.photo && <img src={c.photo} alt="Claim evidence" style={{ maxWidth: '100%' }} />}
                      <p>
                        {c.inspection} {c.decision} {c.replacement} {c.reference}
                      </p>
                    </div>,
                  )
                }
              >
                View
              </Button>
              {user.role !== 'Sales' && c.status === 'Submitted' && (
                <Act op="Inspect claim" params={{ id }} fields={[note('Inspection findings')]} />
              )}
              {user.role === 'Manager' && c.status === 'Inspected' && (
                <>
                  <Act
                    op="Claim decision"
                    disabled={!replacements.length}
                    params={{ id, approve: true }}
                    fields={[
                      select('replacement', 'Replacement tyre', replacements, (x) => x.serial),
                      note(),
                    ]}
                  >
                    Replace
                  </Act>
                  <Act op="Claim decision" params={{ id, approve: false }} fields={[note()]}>
                    Decline
                  </Act>
                  {!replacements.length && <small>Register a replacement serial first.</small>}
                </>
              )}
              {user.role !== 'Sales' && c.status === 'Supplier pending' && (
                <Act
                  op="Close supplier claim"
                  params={{ id }}
                  fields={[num('amount', 'Reimbursement · LKR', 0), note('Supplier response or reference')]}
                />
              )}
            </>
          )
        }}
      />
    </Desk>
  )
}
