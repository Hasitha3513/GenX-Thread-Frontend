import { TradeDiscrepancies } from '../governance/ObligationControls'
import Replenishment from './Replenishment'
import { Beneficiaries, SupplierAdvances, SupplierBatches, ServicePurchases } from './SettlementControls'
import { batchBlocked } from '../../tyreProfile.js'
import React, { useState } from 'react'
import {
  Board,
  Entry,
  Actions,
  Table,
  Act,
  num,
  txt,
  select,
  useApp,
  records,
  money,
  when,
  sku,
  supplier,
  csv,
  dateKey,
  Button,
  Inputs,
} from './Board'
import { WarehouseBins } from './WarehouseControls'
import { Requisitions, SupplierControls, PurchaseBudgets, SupplierPayments } from './ProcurementControls'
import { strictPurchase } from '../../domain/rules/purchaseMatching.js'
import { branchKey, branchName, matchRows, containerCost } from './sourcing'
import { branches } from '../suite/management'
const lotFields = (db) => db.batches.filter((x) => x.depot && !batchBlocked(x))
const lotName = (db, b) => b.code + ' · ' + b.sku + ' · ' + b.depot + ' units'
function Bids() {
  const { db } = useApp()
  return (
    <>
      <Actions>
        <Entry
          op="Record bid"
          fields={[
            supplier(db),
            sku(db),
            num('qty', 'Requested quantity', 10, 1),
            num('minimum', 'Minimum order', 1, 1),
            num('price', 'Unit price', 0, 1),
            num('freight', 'Freight'),
            num('terms', 'Credit days'),
            when('arrival', 'Expected delivery', dateKey(7)),
            when('expiry', 'Valid through', dateKey(3)),
          ]}
        />
      </Actions>
      <Table
        headers="Bid|SKU|Supplier|Qty / minimum|Price|Delivered cost|Terms|Arrival|Expiry|Draft PO"
        rows={records(db, 'bid')
          .sort((a, b) => a.landed - b.landed)
          .map((x) => [
            x.id,
            x.sku,
            db.suppliers.find((s) => s.id === x.supplier)?.name,
            x.qty + ' / ' + x.minimum,
            money(x.price),
            money(x.landed),
            x.terms + ' days',
            x.arrival,
            x.expiry,
            x.po || '',
          ])}
        actions={([id, , , , , , , , expiry, po]) =>
          !po &&
          expiry >= dateKey() && (
            <Act
              op="Award bid"
              params={{ id }}
              fields={[txt('reason', 'Reason if not the lowest price', true)]}
            />
          )
        }
      />
    </>
  )
}
function Matching() {
  const { db, user } = useApp(),
    ls = matchRows(db),
    ok = user.role !== 'Inventory'
  return (
    <>
      <Actions>
        {ok && (
          <Entry
            op="Match supplier bill"
            disabled={!ls.length}
            fields={[
              select('line', 'PO line', ls, (x) => x.id + ' · ' + money(x.price)),
              txt('bill', 'Supplier invoice number'),
              num('qty', 'Billed quantity', 1, 1),
              num('price', 'Unit price', ls[0]?.price, 1),
            ]}
          />
        )}
      </Actions>
      <Table
        headers="Receipt|PO|Date|Units|Received value|Status"
        rows={db.docs
          .filter((d) => d.type === 'Purchase')
          .flatMap((d) =>
            (d.receipts || []).map((r) => [r.id, d.id, r.date, r.units, money(r.value), d.status]),
          )}
        actions={([, id, , , , status]) =>
          user.role === 'Manager' &&
          status === 'Partial' && (
            <Act
              op="Close short PO"
              params={{ id }}
              fields={[txt('note', 'Reason for cancelling remaining units')]}
            />
          )
        }
      />
      <Table
        headers="PO line|Unit price|Ordered|Received|Matched|Unbilled value"
        rows={ls.map((x) => [x.id, money(x.price), x.ordered, x.received, x.billed, money(x.open * x.price)])}
      />
      <Table
        headers="ID|Invoice|PO|SKU|Matched|Disputed|Approval"
        rows={records(db, 'supplierBill').map((x) => [x.id, x.bill, x.po, x.sku, x.matched, x.variance, x.approvedOn ? 'Approved' : strictPurchase(db.docs.find(d => d.id === x.po) || {}) ? 'Pending' : 'Full receipt policy'])}
        actions={([id, , , , , v, approval]) =>
          ok && (
            approval === 'Pending' && !v ? <Act op="Approve supplier invoice" params={{ id }} fields={[txt('note', 'Independent approval evidence')]} /> : !!v && (
            <>
              <Act op="Recheck bill" params={{ id }} />
              <Act
                op="Correct supplier bill"
                params={{ id }}
                fields={[
                  num('qty', 'Revised quantity', 1, 1),
                  num('price', 'Corrected unit price', 1, 1),
                  txt('note', 'Corrected document reference'),
                ]}
              />
            </>
          ))
        }
      />
    </>
  )
}
function Imports() {
  const { db, run } = useApp(),
    [data, set] = useState(null),
    [error, warn] = useState('')
  const fields = [
    supplier(db),
    txt('code', 'Container number'),
    ['currency', 'Currency', 'text', 'USD'],
    num('fx', 'LKR per currency unit', 300, 0.01, 1e8, 0.01),
    num('extras', 'Freight, duty and clearing'),
    ['basis', 'Allocate by', ['Value', 'Weight']],
    csv('lines', 'SKU, quantity, foreign unit price, total kg'),
  ]
  return (
    <>
      <div className="panel stack">
        <p>Example rows</p>
        <pre>
          {db.products
            .filter((p) => !p.verify)
            .slice(0, 2)
            .map((p, i) => p.id + ', 2, ' + (100 + i * 20) + ', ' + (30 + i * 10))
            .join('\n')}
        </pre>
        <form
          className="form"
          onChange={() => set(null)}
          onSubmit={(e) => {
            e.preventDefault()
            const a = Object.fromEntries(new FormData(e.currentTarget))
            try {
              set({ a, rows: containerCost(db, a) })
              warn('')
            } catch (e) {
              warn(e.message)
            }
          }}
        >
          <Inputs fields={fields} />
          <button className="btn">Preview landed costs</button>
        </form>
        {error && <p role="alert">{error}</p>}
        {data && (
          <>
            <Table
              headers="SKU|Qty|Base|Share|Landed"
              rows={data.rows.map((l) => [l.sku, l.qty, money(l.base), money(l.share), money(l.value)])}
            />
            <Button
              primary
              onClick={() =>
                run({ ...data.a, type: 'operation', op: 'Receive container' }, 'Container received', () =>
                  set(null),
                )
              }
            >
              Receive prepaid container
            </Button>
          </>
        )}
      </div>
      <Table
        headers="Container|Date|FX|Lines|Total"
        rows={records(db, 'container').map((x) => [
          x.code,
          x.date,
          x.currency + ' ' + x.fx,
          x.lines.length,
          money(x.value),
        ])}
      />
    </>
  )
}
function Bins() {
  const { db } = useApp()
  const bins = records(db,'warehouseBin').filter(r=>r.status==='Approved')
  return (
    <>
      <Table
        headers="Lot|SKU|Code|Warehouse|Aisle / rack / bin"
        rows={lotFields(db).map((b) => [b.id, b.sku, b.code, b.depot, b.bin || ''])}
        actions={([id, , , , bin]) => (
          <>
            <Act op="Locate lot" params={{ id }} fields={[bins.length ? ['bin','Approved warehouse bin',bins.map(r=>[r.code,r.code+' · '+r.zone+' · '+r.purpose])] : txt('bin', 'Aisle / rack / bin')]} />
            {!!bin && (
              <Act
                op="Verify pick"
                params={{ id }}
                fields={[txt('bin', 'Scan bin'), txt('serial', 'Scan serial for tagged stock', true)]}
              />
            )}
          </>
        )}
      />
      <Table
        headers="Pick|Lot|Bin|Serial"
        rows={records(db, 'pick').map((x) => [x.id, x.lot, x.bin, x.serial])}
      />
    </>
  )
}
function Transfers() {
  const { db } = useApp(),
    all = branches(db)
  const [id, set] = useState('HQ')
  if (db.branchId || all.length < 2)
    return <p>Open Colombo and create a second branch in Owner dashboard to move stock.</p>
  const source = all.find((x) => branchKey(x) === id) || db,
    opts = all.map((x) => [branchKey(x), branchName(x)])
  return (
    <>
      <Actions>
        <select aria-label="Sending warehouse" value={id} onChange={(e) => set(e.target.value)}>
          {opts.map(([v, n]) => (
            <option key={v} value={v}>
              From {n}
            </option>
          ))}
        </select>
        <Entry
          op="Dispatch transfer"
          params={{ source: id }}
          fields={[
            ['destination', 'Receiving branch', opts.filter((x) => x[0] !== id)],
            select('lot', 'Warehouse lot', lotFields(source), (b) => lotName(source, b)),
            num('qty', 'Quantity', 1, 1),
          ]}
        />
      </Actions>
      <Table
        headers="Transfer|Route|SKU|Serials|Sent|Received|In transit|Status|Notes"
        rows={records(db, 'transfer').map((x) => [
          x.id,
          [x.source, x.destination].map((v) => opts.find((o) => o[0] === v)?.[1]).join(' to '),
          x.sku,
          x.serials.join(', '),
          x.qty,
          x.received,
          x.qty - x.received,
          x.status,
          x.receipts?.map((r) => r.note).join(' · '),
        ])}
        actions={([id, , , , , , n]) =>
          n > 0 && (
            <Act
              op="Receive transfer"
              params={{ id }}
              fields={[num('qty', 'Accepted', n, 1, n), txt('note', 'Reason for short receipt', true)]}
            />
          )
        }
      />
    </>
  )
}
export function Sourcing() {
  return (
    <Board
      title="Supply desk"
      subtitle="Purchasing, landed costs and warehouse movements"
      panels={[
        [
          'Supplier bids',
          'Compare delivered prices for the same SKU and quantity. Award a bid to create a draft purchase order.',
          Bids,
          ['Inventory'],
        ],
        [
          'Invoice matching',
          'Compare supplier lines with ordered and received quantities. Exceptions stay open for review. Strict purchase orders recognize a payable only after independent invoice approval.',
          Matching,
        ],
        ['Purchase requisitions', 'Submit and independently review purchase needs. Convert approved quantities to strict purchase orders.', Requisitions, ['Inventory', 'Accounts']],
        ['Supplier controls', 'Review supplier eligibility and fixed-price quantity agreements before new commitments.', SupplierControls, ['Inventory', 'Accounts']],
        ['Purchase budgets', 'Control purchase commitments against independently reviewed monthly cost-centre limits.', PurchaseBudgets, ['Accounts']],
        ['Supplier beneficiaries','Review masked supplier bank changes before bank release.',Beneficiaries,['Accounts']],
        ['Supplier advances','Reserve, approve, allocate and refund supplier advances.',SupplierAdvances,['Accounts']],
        ['Payment batches','Review individual bank payment results and uncertain exposure.',SupplierBatches,['Accounts']],
        ['Service procurement','Certify services separately from physical goods receipts.',ServicePurchases,['Accounts','Inventory']],
        ['Supplier payment approvals', 'Reserve, independently approve and record matched supplier liabilities.', SupplierPayments, ['Accounts']],
        [
          'Containers',
          'Allocate shared charges across SKUs. Review before posting inventory and bank outflow.',
          Imports,
          ['Inventory'],
        ],
        ['Trade discrepancies', 'Record document issues and block receipt until independent evidence clearance.', TradeDiscrepancies, ['Inventory','Accounts']],
        ['Replenishment', 'Calculate suggestions using current stock and confirmed inbound; create ordinary requisitions.', Replenishment, ['Inventory','Accounts']],
        ['Warehouse bins', 'Review unique zone/bin layout and limit depot capacity. Quarantined stock needs explicit release.', WarehouseBins, ['Inventory']],
        [
          'Bin picking',
          'Locate each warehouse lot and check the oldest eligible bin before picking.',
          Bins,
          ['Inventory'],
        ],
        [
          'Branch transfers',
          'Dispatch from one warehouse and confirm each receipt separately. Short quantities remain in transit.',
          Transfers,
          [],
        ],
        [
          'Pick & pack',
          'Orders with assigned bins or a DOT contract require individual checks before dispatch.',
          Packing,
          ['Inventory', 'Sales'],
        ],
        [
          'Imports & returns',
          'Track estimated shipment costs, physical returns and supplier credit recovery.',
          ImportReturns,
          ['Inventory', 'Accounts'],
        ],
      ]}
    />
  )
}

import { Packing, Imports as ImportReturns } from '../review/Fleet'
