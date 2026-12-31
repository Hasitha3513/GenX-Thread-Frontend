import QualityControls from './QualityControls'
import React from 'react'
import { Board, Entry, Actions, Table, Act, num, txt, select, useApp, records, money, note } from './Board'
import { recallDeficits } from '../suite/crm'
import { dateKey } from '../domain'
import { affected, wheelSlots } from './service'
function Recalls() {
  const { db, user } = useApp()
  const shortages = recallDeficits(db, dateKey())
  return (
    <>
      <Actions>
        <Entry
          op="Recall batch"
          fields={[
            select(
              'batch',
              'Lot',
              db.batches.filter((x) => !x.recall),
              (x) => x.code + ' · ' + x.sku,
            ),
            note('Supplier notice / reason'),
          ]}
        />
      </Actions>
      {records(db, 'recall').map((x) => {
        const b = db.batches.find((b) => b.id === x.batch)
        const deficit = x.status === 'Open' && shortages.get(b.sku)
        return (
          <div className="panel stack" key={x.id}>
            <h3>
              {x.id} · {b.code} · {b.sku}
            </h3>
            <p>
              {x.note} · {x.status === 'Open' ? b.shop + b.depot + ' units blocked' : x.decision}
            </p>
            {deficit < 0 && (
              <p className="hint">
                Reserved stock shortage · {-deficit} units for this SKU. Existing holds remain in place.
              </p>
            )}
            <Table
              headers="Invoice|Name|Phone|Qty|Serials|Response"
              rows={affected(db, x.batch).map((d) => [
                d.id,
                d.name,
                d.phone,
                d.qty,
                d.serials.join(', ') || 'Untagged',
                x.contacts[d.id]?.status || 'Awaiting contact',
              ])}
              actions={([doc]) =>
                x.status === 'Open' && (
                  <Act
                    op="Log recall response"
                    params={{ id: x.id, doc }}
                    fields={[
                      ['status', 'Status', ['Contacted', 'Returned', 'Checked']],
                      note('Contact details'),
                    ]}
                  />
                )
              }
            />
            {user.role === 'Manager' && x.status === 'Open' && (
              <Act op="Close recall" params={{ id: x.id }} fields={[note('Reason to release held stock')]} />
            )}
          </div>
        )
      })}
    </>
  )
}
function Wheels() {
  const { db } = useApp()
  return (
    <>
      <a className="link" href="#garage">
        Register vehicles and fit serials in Fleet & workshop
      </a>
      <Table
        headers="ID|Vehicle|Axles|Available positions"
        rows={records(db, 'vehicle').map((v) => [v.id, v.name, v.axles, wheelSlots(v).flat().join(' · ')])}
        actions={([id]) => (
          <Act
            op="Wheel layout"
            params={{ id }}
            fields={[
              ['rear', 'Rear axles', ['Single', 'Dual']],
              ['spare', 'Spare position', ['Yes', 'No']],
            ]}
          />
        )}
      />
    </>
  )
}
function Plans() {
  const { db } = useApp(),
    vs = records(db, 'vehicle'),
    plans = records(db, 'maintenance')
  return (
    <>
      <Actions>
        <Entry
          disabled={!vs.length}
          op="Plan maintenance"
          fields={[
            select('vehicle', 'Vehicle', vs, (v) => v.name + ' · ' + v.measure),
            ['task', 'Task', ['Inspection', 'Rotation']],
            num('interval', 'Interval in vehicle units', 1000, 1),
          ]}
        />
        <a href="#garage" className="link">
          Open vehicle readings
        </a>
      </Actions>
      <Table
        headers="Plan|Vehicle|Task|Reading|Next|Status|Last service"
        rows={plans.map((x) => {
          const v = vs.find((v) => v.id === x.vehicle)
          return [
            x.id,
            v.name,
            x.task,
            v.meter + ' ' + v.measure,
            x.next,
            v.meter >= x.next ? 'Due now' : x.next - v.meter + ' ' + v.measure + ' left',
            x.history[0]?.note || '—',
          ]
        })}
        actions={([id, , , meter]) => (
          <Act
            op="Log maintenance"
            params={{ id }}
            fields={[num('meter', 'Current reading', parseInt(meter)), note('Work completed')]}
          />
        )}
      />
    </>
  )
}
function Awards() {
  const { db } = useApp()
  return (
    <>
      <a href="#claims" className="link">
        Inspect claims and record supplier recoveries
      </a>
      <Table
        headers="Claim|Invoice|Status|Supplier share|Customer share|Recovered"
        rows={records(db, 'claim').map((x) => [
          x.id,
          x.invoice,
          x.status,
          x.award ? money(x.award.covered) : '—',
          x.award ? money(x.award.customer) : '—',
          money(x.recovered || 0),
        ])}
        actions={([id, , status]) =>
          status === 'Inspected' && (
            <Act
              op="Partial award"
              params={{ id }}
              fields={[
                num('cost', 'Claim value', 100000, 1),
                num('rate', 'Covered share (%)', 60, 1, 99),
                note('Supplier agreement'),
              ]}
            />
          )
        }
      />
    </>
  )
}
function JobCosts() {
  const { db } = useApp(),
    parts = records(db, 'part')
  return (
    <>
      <Actions>
        <Entry
          op="Add workshop part"
          fields={[txt('name', 'Part name'), num('qty', 'Units', 1, 1), num('cost', 'Unit cost', 1, 1)]}
        />
        <a href="#garage" className="link">
          Assign or complete a job
        </a>
      </Actions>
      <Table
        headers="Job|Service|Technician|Bay|Parts|Labour|Travel|Billed|Posted expense|Job profit"
        rows={records(db, 'job').map((x) => [
          x.id,
          x.service,
          x.technician,
          x.costing?.bay || '—',
          ...[
            x.costing?.parts,
            x.costing?.labour,
            x.costing?.travel,
            x.amount,
            x.actual,
            x.status === 'Completed' && x.costing ? x.amount - (x.actual ?? x.costing.total) : null,
          ].map((v) => (v == null ? '—' : money(v))),
        ])}
        actions={([id]) => {
          const x = records(db, 'job').find((j) => j.id === id)
          return (
            x.status === 'Assigned' &&
            !x.costing && (
              <Act
                op="Cost job"
                params={{ id }}
                fields={[
                  txt('bay', 'Bay or mobile unit'),
                  [
                    'part',
                    'Part',
                    [['', 'No parts'], ...parts.map((p) => [p.id, p.name + ' · ' + p.qty + ' available'])],
                  ],
                  num('qty', 'Part quantity', 1),
                  num('hours', 'Labour hours', 1),
                  num('rate', 'Hourly rate'),
                  num('travel', 'Travel costs'),
                ]}
              />
            )
          )
        }}
      />
      <Table headers="Part|Quantity|Cost" rows={parts.map((p) => [p.name, p.qty, money(p.cost)])} />
    </>
  )
}
export function Service() {
  return (
    <Board
      title="Tyre lifecycle"
      subtitle="Customer traceability, fitting history and workshop planning"
      panels={[
        ['Quality inspection & CAPA', 'Sample batches, verify instrument calibration and control corrective-action release.', QualityControls, ['Inventory']],
        [
          'Batch recalls',
          'Block a lot and trace original invoices, including previously returned units. Log contact outcomes separately from actual returns.',
          Recalls,
          ['Inventory'],
        ],
        [
          'Wheel layouts',
          'LO and LI mean outer and inner left. RO and RI identify the right pair.',
          Wheels,
          ['Sales'],
        ],
        ['Maintenance', 'Track rotation and inspection by kilometres or engine hours.', Plans, ['Sales']],
        [
          'Warranty shares',
          'Record a partial award instead of a full replacement. Customer share is an estimate, not a receipt.',
          Awards,
          [],
        ],
        [
          'Job costs',
          'Allocate workshop stock, labour and travel to assigned jobs. Estimates are separate from accounting expenses.',
          JobCosts,
          ['Sales'],
        ],
        [
          'Axle & site inspections',
          'Verify axle sizes before fitting. Estimates use the latest measured wear rate and your review limit.',
          Survey,
          ['Sales'],
        ],
        [
          'Retreads & mobile',
          'Track casing custody and urgent visits. Reservations release on rescheduling or completion.',
          Mobile,
          ['Sales'],
        ],
      ]}
    />
  )
}

import { Survey, Mobile } from '../review/Fleet'
