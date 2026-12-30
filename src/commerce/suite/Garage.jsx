import { batchBlocked } from '../../tyreProfile.js'
import React, { useState } from 'react'
import {
  Desk,
  Act,
  Picker,
  Field,
  Metrics,
  Table,
  Button,
  Form,
  Print,
  useApp,
  records,
  num,
  note,
  when,
  select,
  money,
  dateKey,
} from './kit'
import { PhotoField, Passport, NewClaim } from './Stock'
import { item } from '../domain'
import { axleSize, wheelSlots, jobs, lifetime, mounted } from './garage.js'
function Inspect({ unit }) {
  const { run } = useApp(),
    [photo, set] = useState('')
  return (
    <Form
      button="Save inspection"
      submit={(data) => run({ ...data, unit, photo, type: 'operation', op: 'Inspect tyre' })}
    >
      <Field name="depth" title="Tread depth · mm" type="number" min="0" step="0.1" required />
      <Field name="pressure" title="Cold pressure · psi" type="number" min="0" required />
      <Field name="condition" title="Technician recommendation" options={['Monitor', 'Service', 'Replace']} />
      <Field title="Damage or observations" name="note" required />
      <PhotoField set={set} />
    </Form>
  )
}
function Fitment({ vehicle: v, units, customer }) {
  const { db, show } = useApp(),
    [pos, selectPos] = useState(wheelSlots(v)[0][0])
  const fits = records(db, 'fit').filter((f) => f.vehicle === v.id && !f.removed)
  const current = fits.find((x) => x.position === pos),
    unit = units.find((x) => x.id === current?.unit)
  const spare = units.filter(
    (x) =>
      x.status === 'Issued' &&
      !batchBlocked(db.batches.find((b) => b.id === x.batch)) &&
      !mounted(db, x.id) &&
      item(db, x.sku).size.toLowerCase() === axleSize(v, pos).toLowerCase(),
  )
  return (
    <div className="panel stack">
      <div className="between wrap">
        <h2>
          {v.name} · {v.model}
        </h2>
        <Act
          op="Update meter"
          params={{ id: v.id }}
          fields={[num('meter', 'Reading · ' + v.measure, v.meter, v.meter)]}
        />
      </div>
      <div className="op-layout">
        <div className="op-axles">
          <div className="op-cab">
            <span>FRONT</span>
          </div>
          {wheelSlots(v).map((x, i) => (
            <div className="op-axle" key={i}>
              {x.map((key) => {
                return (
                  <button
                    key={key}
                    aria-label={'Axle ' + key}
                    aria-pressed={key === pos}
                    className={fits.some((f) => f.position === key) ? 'installed' : ''}
                    onClick={() => selectPos(key)}
                  >
                    {key}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <div className="stack">
          <small>
            Axle {pos} · {axleSize(v, pos)} · {v.meter} {v.measure}
          </small>
          {unit ? (
            <>
              <h2>{unit.serial}</h2>
              <p>
                Fitted {current.date} · {pos === 'Spare' ? 0 : v.meter - current.start} {v.measure} in this
                position
              </p>
              <Button onClick={() => show('Tyre passport', <Passport id={unit.id} />)}>View passport</Button>
              {!customer && <Act op="Remove tyre" params={{ id: current.id }} fields={[note()]} />}
            </>
          ) : (
            <>
              <h2>Empty position</h2>
              {!customer &&
                (spare.length ? (
                  <Act
                    op="Fit tyre"
                    primary
                    params={{ vehicle: v.id, position: pos }}
                    fields={[select('unit', 'Matching delivered serial', spare, (x) => x.serial)]}
                  />
                ) : (
                  <p>
                    Register an issued {axleSize(v, pos)} tyre for this customer in{' '}
                    <a className="link" href="#serials">
                      Tyre passports
                    </a>
                    .
                  </p>
                ))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
export function Garage() {
  const { db, user, show } = useApp(),
    customer = user.role === 'Customer'
  const [party, choose] = useState(customer ? user.id : db.customers[0]?.id),
    [plate, setPlate] = useState(''),
    [tab, set] = useState('Vehicles')
  const own = (k) => records(db, k).filter((x) => x.party === party)
  const vehicles = own('vehicle'),
    v = vehicles.find((x) => x.id === plate) || vehicles[0],
    units = own('unit').filter(
      (x) => x.invoice && db.docs.some((d) => d.id === x.invoice && d.status === 'Completed'),
    ),
    cards = own('job'),
    credits = own('buyback')
  const sizes = [
    ...new Set([
      ...units.map((x) => item(db, x.sku).size),
      ...db.products.filter((p) => !p.verify).map((x) => x.size),
    ]),
  ]
  const booking = (
    <Act
      op="Book service"
      params={{ party }}
      primary
      disabled={!v}
      fields={[
        select('vehicle', 'Vehicle', vehicles),
        ['mode', 'Visit type', ['Workshop', 'Mobile']],
        ['service', 'Service', jobs],
        when('visit', 'Visit date', dateKey(), { min: dateKey() }),
        ['location', 'Site address or workshop branch'],
      ]}
    />
  )
  return (
    <Desk
      title={customer ? 'My garage' : 'Fleet & workshop'}
      note="Select a wheel to see its tyre. Use the current vehicle reading when fitting or removing tyres."
      tabs={['Vehicles', 'Tyre history', 'Job cards', 'Buybacks']}
      active={tab}
      onTab={set}
      actions={
        customer ? (
          <a className="btn" href="#shop">
            My account
          </a>
        ) : (
          <a className="btn" href="#serials">
            Tyre passports
          </a>
        )
      }
    >
      <div className="op-filter">
        {!customer && <Picker title="Customer" rows={db.customers} value={party} set={choose} />}
        <Act
          primary
          op="Add vehicle"
          params={{ party }}
          fields={[
            ['name', 'Registration / plant ID'],
            ['model', 'Make and model'],
            ['size', 'Tyre size', sizes],
            num('axles', 'Axles', 2, 1, 6),
            ['measure', 'Meter unit', ['km', 'hours']],
            num('meter', 'Current reading', 0),
          ]}
          after={(id) => {
            setPlate(id)
            set('Vehicles')
          }}
        />
        {booking}
      </div>
      <Metrics
        items={[
          ['Vehicles', vehicles.length],
          ['Serials', units.length],
          ['Open jobs', cards.filter((x) => ['Booked', 'Assigned'].includes(x.status)).length],
        ]}
      />
      {tab === 'Vehicles' &&
        (v ? (
          <>
            <Picker title="Vehicle" rows={vehicles} value={v.id} set={setPlate} />
            <Fitment key={v.id} vehicle={v} units={units} customer={customer} />
          </>
        ) : (
          <div className="op-detail stack">
            <p>Add a vehicle to map wheel positions or request a mobile visit.</p>
            {user.role === 'Manager' && (
              <Act
                op="Try sample fitment"
                params={{ party }}
                info={
                  <p>
                    Attach a sample tyre to an existing completed demo sale and add a two-axle vehicle with a
                    320-hour inspection history.
                  </p>
                }
              />
            )}
          </div>
        ))}
      {tab === 'Tyre history' && (
        <Table
          headers="Serial|Size|Status|KM|Hours|Lifetime cost"
          rows={units.map((x) => {
            const l = lifetime(db, x)
            return [x.serial, item(db, x.sku).size, x.status, l.km, l.hours, money(l.cost)]
          })}
          actions={([s]) => {
            const x = units.find((x) => x.serial === s)
            return (
              <>
                <Button onClick={() => show('Tyre passport', <Passport id={x.id} />)}>History</Button>
                {x.status === 'Issued' &&
                  (customer ? (
                    <Button
                      disabled={x.until < dateKey()}
                      onClick={() => show('Warranty claim', <NewClaim unit={x.id} />)}
                    >
                      Claim
                    </Button>
                  ) : (
                    <>
                      <Button onClick={() => show('Inspect tyre', <Inspect unit={x.id} />)}>Inspect</Button>
                      <Act
                        op="Record work"
                        info={<p>Customer cost history only. Workshop payments post through job cards.</p>}
                        params={{ unit: x.id }}
                        fields={[['service', 'Work', jobs], num('cost', 'Cost', 0), note('Details')]}
                      />
                    </>
                  ))}
              </>
            )
          }}
        />
      )}
      {tab === 'Job cards' && (
        <Table
          headers="Job|Vehicle|Work|Visit|Location|Technician|Status"
          rows={cards.map((x) => [
            x.id,
            vehicles.find((v) => v.id === x.vehicle)?.name,
            x.service,
            x.visit + ' ' + (x.slot || ''),
            x.mode + ' · ' + x.location,
            x.technician || '—',
            x.status,
          ])}
          actions={([id]) => {
            const r = cards.find((x) => x.id === id)
            return (
              <>
                <Button
                  onClick={() =>
                    show(
                      'Job card ' + id,
                      <div className="stack">
                        <h2>
                          {r.service} · {r.mode}
                        </h2>
                        <p>
                          {r.visit} {r.slot} · {r.location} · {r.technician}
                        </p>
                        <p>
                          {r.status} · {r.note} {money(r.amount || 0)}
                        </p>
                        <Print />
                      </div>,
                    )
                  }
                >
                  View
                </Button>
                {!customer && r.status === 'Booked' && (
                  <Act
                    op="Assign technician"
                    params={{ id }}
                    fields={[
                      ['technician', 'Technician'],
                      ['slot', 'Time', 'time'],
                      num('duration', 'Duration in minutes', 60, 1, 1440),
                      num('travelMinutes', 'Travel buffer in minutes', 0, 0, 720),
                    ]}
                  />
                )}
                {!customer && r.status === 'Assigned' && (
                  <Act
                    op="Complete job"
                    params={{ id }}
                    fields={[
                      [
                        'unit',
                        'Tyre',
                        [
                          ['', 'Vehicle only'],
                          ...units.filter((x) => x.status === 'Issued').map((x) => [x.id, x.serial]),
                        ],
                        '',
                        { optional: true },
                      ],
                      num('amount', 'Cash received', 0),
                      ...(r.costing
                        ? [
                            ['labourMode', 'Labour cost', ['Direct', 'Payroll']],
                            [
                              'actual',
                              'New expenses only (LKR) · blank uses estimate excluding payroll',
                              'number',
                              '',
                              { optional: true, min: 0 },
                            ],
                          ]
                        : []),
                      note('Work performed'),
                    ]}
                  />
                )}
                {['Booked', 'Assigned'].includes(r.status) && (
                  <Act op="Cancel booking" params={{ id }} fields={[note()]} />
                )}
              </>
            )
          }}
        />
      )}
      {tab === 'Buybacks' && (
        <>
          {!customer && (
            <div>
              <Act
                op="Issue buyback"
                params={{ party }}
                fields={[
                  ['serial', 'Old tyre serial'],
                  num('value', 'Trade-in value', undefined, 1),
                  note('Condition'),
                ]}
              />
            </div>
          )}
          <p>Available trade-in credits can be used once at the point of sale.</p>
          <Table
            headers="Credit|Serial|Value|Status|Invoice"
            rows={credits.map((x) => [x.id, x.serial, money(x.value), x.status, x.invoice || '—'])}
          />
        </>
      )}
    </Desk>
  )
}
