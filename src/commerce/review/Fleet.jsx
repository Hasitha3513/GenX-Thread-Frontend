import React, { useState } from 'react'
import {
  useApp,
  Act,
  Entry,
  Table,
  Inputs,
  Form,
  txt,
  num,
  when,
  select,
  note,
  party,
  sku,
  records,
  money,
  dateKey,
  Actions,
} from '../advanced/Board'
import { PhotoField } from '../suite/Stock'
import { areas } from '../domain.js'
import { received } from '../suite/counter.js'
import { remaining } from '../advanced/trade.js'
import { layouts, wearTrend, packList, landedVariance, age } from './fleet.js'
export function Readings({ unit }) {
  const { run } = useApp(),
    [photo, set] = useState(''),
    [second, more] = useState('')
  return (
    <Form
      button="Save survey"
      submit={(data) => run({ ...data, op: 'Site survey', type: 'operation', id: unit, photo, second })}
    >
      <Inputs
        fields={[
          txt('site', 'Work site'),
          num('meter', 'Machine hours or odometer'),
          txt('readings', 'Tread readings in mm, separated by commas'),
          num('limit', 'Technician review depth · mm', undefined, 0, 200, 0.1),
          num('pressure', 'Cold pressure · psi'),
          ['condition', 'Recommendation', ['Monitor', 'Service', 'Replace']],
          note('Technician notes'),
        ]}
      />
      <PhotoField set={set} />
      <PhotoField set={more} />
    </Form>
  )
}
export function Survey() {
  const { db, show } = useApp(),
    units = records(db, 'unit')
  return (
    <>
      <Table
        headers="Vehicle|Machine|Layout|Axle sizes|Verified against"
        rows={records(db, 'vehicle').map((v) => [
          v.id,
          v.name,
          v.template || 'Standard',
          v.sizes?.join(' / ') || v.size,
          v.source || '—',
        ])}
        actions={([id]) => (
          <Act
            op="Verify axle plan"
            params={{ id }}
            fields={[
              ['template', 'Layout', Object.keys(layouts)],
              txt('sizes', 'Front to rear, comma-separated sizes · 2 axles or 3 for dump truck and trailer'),
              txt('source', 'Verification source'),
            ]}
          />
        )}
      />
      <h3>Mounted units</h3>
      <Table
        headers="Unit|Serial|Vehicle|Position"
        rows={records(db, 'fit')
          .filter((f) => !f.removed)
          .map((f) => [f.unit, units.find((x) => x.id === f.unit)?.serial, f.vehicle, f.position])}
        actions={([unit]) => (
          <button className="btn" onClick={() => show('Site survey', <Readings unit={unit} />)}>
            New survey
          </button>
        )}
      />
      <Table
        headers="Survey|Site|Serial|Position|Reading|Tread · mm|Trend|Recommendation"
        rows={records(db, 'inspection')
          .filter((x) => x.fit)
          .map((x) => [
            x.id,
            x.site,
            units.find((u) => u.id === x.unit)?.serial,
            x.position,
            x.meter + ' ' + x.measure,
            x.readings.join(' / '),
            wearTrend(db, x),
            x.condition,
          ])}
        actions={([id]) => {
          const x = records(db, 'inspection').find((r) => r.id === id)
          return (
            <button
              className="btn"
              onClick={() =>
                show(
                  id,
                  <>
                    <p>{x.note}</p>
                    {[x.photo, x.second].map(
                      (p, i) => p && <img key={i} src={p} width="200" alt={'Inspection ' + (i + 1)} />,
                    )}
                  </>,
                )
              }
            >
              Details
            </button>
          )
        }}
      />
    </>
  )
}
export function Mobile() {
  const { db } = useApp()
  return (
    <>
      <Actions>
        <Entry
          op="Send casing"
          fields={[
            select(
              'id',
              'Unmounted unit',
              records(db, 'unit').filter(
                (x) =>
                  x.status === 'Issued' && !records(db, 'fit').some((f) => f.unit === x.id && !f.removed),
              ),
              (x) => x.serial,
            ),
            txt('vendor', 'Retreader'),
          ]}
        />
      </Actions>
      <Table
        headers="Casing|Serial|Vendor|Cycle|Sent|Status|Received|Cost|Outcome"
        rows={records(db, 'casing').map((x) => [
          x.id,
          x.serial,
          x.vendor,
          x.cycle,
          x.date,
          x.status,
          x.returned,
          money(x.cost || 0),
          x.note,
        ])}
        actions={([id, , , , , s]) =>
          s === 'Sent' && (
            <Act
              op="Receive casing"
              params={{ id }}
              fields={[
                ['status', 'Outcome', ['Returned', 'Scrapped']],
                num('cost', 'Charge'),
                note('Inspection or scrap reason'),
              ]}
            />
          )
        }
      />
      <h3>Mobile appointments</h3>
      <Table
        headers="Job|Site|Visit|Status|Team|Response|Availability|Stock|Travel"
        rows={records(db, 'job')
          .filter((j) => j.mode === 'Mobile')
          .map(({ id, location, visit, status, technician, slot, call: c }) => [
            id,
            location,
            visit,
            status,
            c && [technician, slot, c.van].join(' · '),
            c && c.response + ' min',
            c?.window,
            c && c.sku + ' × ' + c.qty,
            c && money(c.travel),
          ])}
        actions={([id, , , s, team]) =>
          s === 'Booked' ? (
            <Act
              op="Reserve call-out"
              params={{ id }}
              fields={[
                txt('technician', 'Technician'),
                txt('van', 'Van'),
                txt('window', 'Machine availability'),
                ['slot', 'Departure', 'time'],
                num('response', 'Response minutes', 30, 1),
                num('duration', 'Work minutes', 60, 1),
                num('travelMinutes', 'Travel minutes', 30),
                num('travel', 'Travel estimate', 0),
                sku(db),
                num('qty', 'Reserve units', 1, 1),
              ]}
            />
          ) : (
            s === 'Assigned' &&
            team && (
              <Act op="Reschedule call-out" params={{ id }} fields={[when('visit', 'New visit'), note()]} />
            )
          )
        }
      />
    </>
  )
}
export function Packing() {
  const { db, user } = useApp(),
    orders = db.docs.filter((x) => x.delivery === 'Delivery' && ['Confirmed', 'Ready'].includes(x.status)),
    manager = user.role === 'Manager'
  const units = records(db, 'unit').filter((x) => x.status === 'In stock'),
    ageWeeks = units.map((x) => age(x, dateKey()))
  const buckets = [0, 26, 52, 104]
  return (
    <>
      <Actions>
        {user.role !== 'Inventory' && (
          <Entry
            op="Set DOT contract"
            fields={[party(db), num('weeks', 'Maximum weeks', 52, 1), note('Contract reference')]}
          />
        )}
        {manager && (
          <Entry
            op="Delivery zone"
            fields={[
              ['area', 'Area', [...areas(db), 'Other']],
              num('capacity', 'Units per run', 4, 1),
              num('base', 'Base per run', 0),
              num('rate', 'Per unit', 0),
              num('lift', 'Unloading per run', 0),
            ]}
          />
        )}
      </Actions>
      {user.role !== 'Sales' && (
        <Actions>
          <Entry
            op="Locate lot"
            fields={[
              select(
                'id',
                'Order lot',
                db.batches.filter((b) =>
                  orders.some((d) => d.lines.some((l) => l.parts?.some((p) => p.batch === b.id))),
                ),
              ),
              txt('bin', 'Bin code'),
            ]}
          >
            Assign order bin
          </Entry>
        </Actions>
      )}
      <p className="hint">
        DOT by manufacture week ·{' '}
        {buckets
          .map(
            (w, i) =>
              w +
              '–' +
              ((buckets[i + 1] || Infinity) - 1) +
              ' wk · ' +
              ageWeeks.filter((n) => n != null && n >= w && n < (buckets[i + 1] || Infinity)).length,
          )
          .join(' / ')}{' '}
        · Review{' '}
        {db.products.reduce((n, p) => n + p.shop + p.depot, 0) -
          units.length +
          ageWeeks.filter((n) => n == null).length}{' '}
        without DOT
      </p>
      <Table
        headers="Order|Customer|Area|Runs|Window|Remaining|Agent|Handed over"
        rows={orders.map((d) => [
          d.id,
          d.name,
          d.area,
          d.plan?.runs || 1,
          d.plan?.window || '—',
          d.lines.reduce((n, l) => n + remaining(d, l), 0),
          d.agent,
          d.trips?.map((t) => t.agent + ' × ' + t.qty).join(', '),
        ])}
        actions={([id, , , , , , , sent]) =>
          manager &&
          sent && (
            <Act
              op="Close refused balance"
              info={
                <p>
                  Bring back all remaining units. The accepted lines and delivery fee remain outstanding for
                  collection. Standard unpaid COD only.
                </p>
              }
              params={{ id }}
              fields={[txt('serials', 'Returned serials, comma-separated', true), note('Refusal evidence')]}
            />
          )
        }
      />
      {orders.map((d) => (
        <section key={d.id}>
          <h3>
            {d.id} · {d.name}
          </h3>
          <Table
            headers="Line|SKU|Lot|Bin|Serial|Weeks / limit|Check"
            rows={packList(db, d, dateKey()).map((p) => [
              p.key,
              p.sku,
              p.lot,
              p.bin,
              p.serial || 'Loose',
              (p.weeks ?? 'Unknown') + ' / ' + (p.limit ?? '—'),
              p.problem || p.packed?.picker || 'Pending',
            ])}
            actions={([key, , , , serial, , status]) =>
              status === 'Pending' &&
              user.role !== 'Sales' && (
                <Act
                  op="Pack unit"
                  params={{ id: d.id, key }}
                  fields={[
                    txt('bin', 'Scan bin'),
                    ...(serial === 'Loose' ? [] : [txt('serial', 'Scan serial')]),
                    ['check', 'Size, quantity and packaging', ['Unchecked', 'Checked']],
                  ]}
                />
              )
            }
          />
        </section>
      ))}
      <Table
        headers="Area|Units / run|Base|Per unit|Unloading"
        rows={records(db, 'zone').map((x) => [
          x.area,
          x.capacity,
          money(x.base),
          money(x.rate),
          money(x.lift),
        ])}
      />
      <Table
        headers="Customer|Maximum weeks|Contract"
        rows={records(db, 'ageRule').map((x) => [x.party, x.weeks, x.note])}
      />
    </>
  )
}
export function Imports() {
  const { db, user } = useApp(),
    stock = user.role !== 'Accounts',
    accounts = user.role !== 'Inventory',
    bills = received(db)
  return (
    <>
      <Actions>
        {stock && (
          <Entry
            op="Ship import"
            fields={[
              select(
                'po',
                'Purchase order',
                db.docs.filter((d) => d.type === 'Purchase' && d.status === 'Ordered'),
                (d) => d.id + ' · ' + d.name,
              ),
              txt('container', 'Container'),
              when('eta', 'ETA'),
              num('deposit', 'Deposit reference amount · tracking only', 0),
              num('foreign', 'Foreign invoice total', undefined, 1),
              num('fx', 'Estimated FX', undefined, 0.0001, 1e6, 0.0001),
              num('clearing', 'Freight & clearing', 0),
            ]}
          />
        )}
        {accounts && (
          <Entry
            op="Authorise supplier return"
            fields={[
              select(
                'batch',
                'Received lot',
                db.batches.filter((b) => b.shop + b.depot && bills.some((d) => d.id === b.ref)),
                (b) => b.id + ' · ' + b.sku,
              ),
              ['place', 'Location', ['shop', 'depot']],
              num('qty', 'Quantity', 1, 1),
              txt('authority', 'Supplier authorisation'),
              note(),
            ]}
          />
        )}
      </Actions>
      <p>
        Shipment estimates use PO units. Variances are previews. Transfers and undelivered stock can leave an
        unallocated difference.
      </p>
      <Table
        headers="Shipment|PO lines|Container|Status|ETA|Deposit|Estimate|Actual|Sold Δ|On hand Δ"
        rows={records(db, 'shipment').map((x) => {
          const v = landedVariance(db, x)
          return [
            x.id,
            x.po +
              ' · ' +
              db.docs
                .find((d) => d.id === x.po)
                .lines.map((l) => l.id + ' × ' + l.qty)
                .join(', '),
            x.container,
            x.status,
            x.eta,
            money(x.deposit),
            money(x.estimate),
            x.actual && money(x.actual),
            money(v.soldShare),
            money(v.leftShare),
          ]
        })}
        actions={([id, , , s, eta]) =>
          s !== 'Final' && (
            <Act
              op="Update shipment"
              params={{ id }}
              fields={[
                [
                  'status',
                  'Stage',
                  ['At sea', 'At port', 'Clearing', 'Released', ...(accounts ? ['Final'] : [])],
                ],
                when('eta', 'ETA', eta),
                txt('invoice', 'Final invoice', true),
                num('fx', 'Final FX', 1, 0.0001, 1e6, 0.0001),
                num('clearing', 'Final charges', 0),
              ]}
            />
          )
        }
      />
      <h3>Supplier returns</h3>
      <Table
        headers="Authorisation|PO|Batch|Qty|Status|Reference|Goods|Tax|Applied to"
        rows={records(db, 'rma').map((r) => [
          r.id,
          r.ref,
          r.batch,
          r.qty,
          r.status,
          r.credit || r.authority,
          money(r.base),
          money(r.tax || 0),
          r.target,
        ])}
        actions={([id, , , , s]) =>
          s === 'Authorised' && stock ? (
            <Act op="Dispatch supplier return" params={{ id }} />
          ) : s === 'Dispatched' && accounts ? (
            <Act
              op="Supplier credit note"
              params={{ id }}
              fields={[txt('credit', 'Credit note'), num('tax', 'Approved tax adjustment', 0)]}
            />
          ) : s === 'Credited' && accounts ? (
            <Act
              op="Recover supplier credit"
              params={{ id }}
              fields={[
                ['mode', 'Method', ['Cash', 'Offset']],
                [
                  'target',
                  'Offset bill only',
                  [
                    ['', 'Cash'],
                    ...bills.filter((d) => d.total > d.paid).map((d) => [d.id, d.id + ' · ' + d.name]),
                  ],
                  '',
                  { optional: true },
                ],
              ]}
            />
          ) : null
        }
      />
    </>
  )
}
