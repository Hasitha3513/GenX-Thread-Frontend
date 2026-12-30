import React, { useState } from 'react'
import {
  Act,
  Field,
  Form,
  Inputs,
  Metrics,
  Table,
  dateKey,
  note,
  num,
  records,
  select,
  useApp,
  when,
} from '../suite/kit'
import { Readings } from '../review/Fleet'
import {
  fitted,
  fitName,
  vehicle,
  serial,
  wearPlan,
  activeSensors,
  sensorState,
  pairs,
  damageTypes,
} from './workshop'
const txt = (k, title) => [k, title, 'text']
const fitTitle = (db, id) =>
  fitName(
    db,
    records(db, 'fit').find((f) => f.id === id),
  )
function Start() {
  const { db, user } = useApp()
  const eligible = db.customers.filter(
    (c) =>
      db.docs.some(
        (d) =>
          d.party === c.id &&
          d.type === 'Sale' &&
          d.status === 'Completed' &&
          d.date >= '2025-04-01' &&
          d.lines[0]?.parts?.length,
      ) && !records(db, 'vehicle').some((v) => v.party === c.id),
  )
  return (
    <section className="panel stack">
      <h3>Start with a fitted tyre</h3>
      <p>
        Register a serial, then fit it to a vehicle in the workshop. A sample fitment adds a vehicle and an
        issued serial to this demo.
      </p>
      <div className="row wrap">
        <a className="btn" href="#garage">
          Fleet & workshop
        </a>
        {eligible.length > 0 && user.role === 'Manager' && (
          <Act op="Try sample fitment" fields={[select('party', 'Customer', eligible)]} />
        )}
      </div>
    </section>
  )
}
export function Wear() {
  const { db, show } = useApp(),
    [km, mileage] = useState(''),
    [hours, duty] = useState('')
  const day = dateKey()
  const list = fitted(db).map((f) => ({ f, ...wearPlan(db, f, day, f.measure === 'hours' ? +hours : +km) }))
  const plans = records(db, 'reviewPlan')
  return (
    <>
      <Metrics
        items={[
          ['Mounted tyres', list.length],
          ['Review now', list.filter((x) => x.state === 'Review now').length],
          ['Scheduled', plans.filter((x) => !x.closed).length],
          ['Equipment tyres', list.filter((x) => x.measure === 'hours').length],
        ]}
      />
      {!list.length ? (
        <Start />
      ) : (
        <>
          <section className="stack panel">
            <h2>Wear & replacement planning</h2>
            <p>
              Two surveys at different readings on the same fitment estimate wear from the shallowest groove.
              Daily use converts remaining hours or kilometres to a planning date. A technician sets the
              review depth and makes the replacement decision.
            </p>
            <div className="two">
              <Field
                type="number"
                title="Road use · km per day"
                min="0"
                value={km}
                onChange={(e) => mileage(e.target.value)}
              />
              <Field
                type="number"
                title="Machine duty · hours per day"
                min="0"
                max="24"
                value={hours}
                onChange={(e) => duty(+e.target.value > 24 ? '24' : e.target.value)}
              />
            </div>
          </section>
          <div className="care-fits">
            {list.map((x) => (
              <section className="panel stack" key={x.f.id}>
                <div className="between wrap">
                  <strong>{fitName(db, x.f)}</strong>
                  <span className={'care-tag ' + (x.state === 'Review now' ? 'warn' : '')}>{x.state}</span>
                </div>
                <small>
                  {vehicle(db, x.f).model} · Current meter {x.meter} {x.measure}
                </small>
                {x.last && (
                  <>
                    <div className="between">
                      <b>{x.last.depth} mm</b>
                      <small>Review depth {x.last.limit} mm</small>
                    </div>
                    <small>Groove readings · {x.last.readings.join(' / ')} mm</small>
                  </>
                )}
                {x.rate && (
                  <>
                    <strong>
                      {(x.rate * 100).toFixed(2)} mm per 100 {x.measure}
                    </strong>
                    <span>
                      {x.remaining} {x.measure} to review · Meter {x.target}
                    </span>
                  </>
                )}
                {x.due && <small>Estimated date · {x.due}</small>}
                <div className="row wrap">
                  <button className="btn" onClick={() => show('Site survey', <Readings unit={x.f.unit} />)}>
                    New survey
                  </button>
                  {!x.scheduled && (
                    <Act
                      op="Schedule tyre review"
                      params={{ fit: x.f.id }}
                      fields={[
                        ['task', 'Action', ['Inspect', 'Replace', 'Check pressure']],
                        num('at', 'Target meter · ' + x.measure, Math.max(x.meter, x.target || 0), x.meter),
                        when('due', 'Review date', x.state === 'Review now' ? day : x.due || day, {
                          min: day,
                        }),
                        note(),
                      ]}
                    />
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {plans.length > 0 && (
        <Table
          headers="Plan|Vehicle & tyre|Action|Target|Date|Status|Note"
          rows={plans.map((x) => {
            const f = fitted(db).find((f) => f.id === x.fit)
            return [
              x.id,
              fitTitle(db, x.fit),
              x.task,
              x.at + ' ' + x.measure,
              x.due,
              x.closed
                ? 'Completed'
                : !f
                  ? 'Removed'
                  : x.due <= day || vehicle(db, f).meter >= x.at
                    ? 'Due'
                    : 'Planned',
              x.outcome || x.note,
            ]
          })}
          actions={([id, , , , , state]) =>
            state !== 'Completed' && (
              <Act op="Complete tyre review" params={{ id }} fields={[note('Outcome')]} />
            )
          }
        />
      )}
    </>
  )
}
export function Sensors() {
  const { db } = useApp()
  const list = activeSensors(db),
    free = fitted(db).filter((f) => !list.some((x) => x.fit === f.id))
  return (
    <>
      {!fitted(db).length && <Start />}
      <div className="panel stack">
        <h2>Tyre pressure monitoring</h2>
        <p>
          Record readings from the vehicle display or pressure gauge. Reference limits come from your checked
          vehicle specification. This demo has no live sensor connection.
        </p>
        {free.length > 0 && (
          <div>
            <Act
              primary
              op="Pair TPMS sensor"
              fields={[
                select('fit', 'Fitted position', free, (x) => fitName(db, x)),
                txt('code', 'Sensor ID'),
                num('low', 'Lower bound · psi', undefined, 0.1, 999, 0.1),
                num('high', 'Upper bound · psi', undefined, 0.1, 1000, 0.1),
                txt('source', 'Source of pressure limits'),
              ]}
            />
          </div>
        )}
      </div>
      <div className="care-fits">
        {list.map((x) => {
          const r = sensorState(db, x)
          return (
            <section className="stack panel" key={x.id}>
              <div className="between wrap">
                <b>{x.code}</b>
                <span className={'care-tag ' + (r && r.state !== 'Within range' ? 'warn' : '')}>
                  {r?.state || 'Awaiting reading'}
                </span>
              </div>
              <h3>{fitTitle(db, x.fit)}</h3>
              {r && (
                <b>
                  {r.psi} psi · {r.temp} °C · Battery {r.battery}%
                </b>
              )}
              <small>
                Limits {x.low}–{x.high} psi · {x.source}
              </small>
              <div className="row wrap">
                <Act
                  primary
                  op="Log pressure"
                  params={{ sensor: x.id }}
                  fields={[
                    num('psi', 'Pressure · psi', undefined, 0, 2000, 0.1),
                    num('temp', 'Temperature · °C', undefined, -100, 300, 0.1),
                    num('battery', 'Sensor battery %', undefined, 0, 100),
                  ]}
                />
                <Act op="Unpair sensor" params={{ id: x.id }} fields={[note()]} />
              </div>
            </section>
          )
        })}
      </div>
      <Table
        headers="Date|Sensor|Fitment|psi|°C|Battery|Range check"
        rows={records(db, 'sensorReading').map((r) => {
          const s = records(db, 'sensor').find((x) => x.id === r.sensor)
          return [r.date, s.code, fitTitle(db, s.fit), r.psi, r.temp, r.battery + '%', r.state]
        })}
      />
    </>
  )
}
export function Duals() {
  const { db } = useApp(),
    duals = pairs(db)
  return (
    <>
      <section className="panel stack">
        <h2>Dual-wheel matching</h2>
        <p>
          Compare the inner and outer tyres on the same side of one axle. Measure both circumferences under
          the same conditions and enter the manufacturer’s allowed difference. A technician must confirm
          compatibility.
        </p>
        {!duals.length && (
          <p>
            Fit an inner tyre to a dual axle first.{' '}
            <a className="link" href="#garage">
              Open workshop
            </a>
          </p>
        )}
        {duals.map(([i, o]) => (
          <div key={i.id} className="between wrap">
            <b>
              {fitName(db, i)} · {o ? serial(db, o) : 'Missing outer tyre'}
            </b>
            {o && (
              <Act
                op="Check dual wheels"
                params={{ inner: i.id, outer: o.id }}
                fields={[
                  num('left', 'Inner circumference · mm', undefined, 1, 100000, 0.01),
                  num('right', 'Outer circumference · mm', undefined, 1, 100000, 0.01),
                  num('tolerance', 'Allowed difference · mm', undefined, 0, 10000, 0.01),
                  txt('source', 'Manufacturer reference'),
                ]}
              />
            )}
          </div>
        ))}
      </section>
      <Table
        headers="Date|Inner|Outer|Difference mm|Allowed mm|Reference|Result"
        rows={records(db, 'pairCheck').map((x) => [
          x.date,
          fitTitle(db, x.inner),
          fitTitle(db, x.outer),
          x.difference,
          x.tolerance,
          x.source,
          x.state,
        ])}
      />
    </>
  )
}
function Pin({ src, pos, move }) {
  return (
    <div
      className="care-pin"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        move?.([
          Math.round(((e.clientX - r.left) * 100) / r.width),
          Math.round(((e.clientY - r.top) * 100) / r.height),
        ])
      }}
    >
      <img src={src} alt="Tyre inspection" />
      {pos && <i style={{ left: pos[0] + '%', top: pos[1] + '%' }} />}
    </div>
  )
}
function DamageForm({ units }) {
  const { run, notify } = useApp(),
    [src, preview] = useState(''),
    [pos, move] = useState(null),
    [busy, set] = useState(false)
  async function pick(file) {
    preview('')
    move(null)
    if (!file) return
    set(true)
    try {
      if (file.size > 12e6) throw Error()
      const img = await createImageBitmap(file),
        c = document.createElement('canvas')
      const scale = Math.min(1, 720 / Math.max(img.width, img.height))
      c.width = img.width * scale
      c.height = img.height * scale
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      img.close()
      let data = c.toDataURL('image/jpeg', 0.8)
      if (data.length >= 300000) data = c.toDataURL('image/jpeg', 0.46)
      if (data.length >= 300000) throw Error()
      preview(data)
    } catch {
      notify('Use a smaller JPEG, PNG or WebP photo.', true)
    } finally {
      set(false)
    }
  }
  return (
    <Form
      button="Send for review"
      disabled={busy || !pos}
      submit={(a) =>
        run(
          { ...a, type: 'operation', op: 'Record tyre damage', x: pos[0], y: pos[1], photo: src },
          'Inspection queued',
        )
      }
    >
      <Inputs
        fields={[
          select('unit', 'Tyre serial', units, (x) => x.serial),
          ['area', 'Location', ['Sidewall', 'Tread', 'Shoulder', 'Bead']],
          ['symptom', 'Observation', damageTypes],
        ]}
      />
      <Field
        title="Inspection photo"
        type="file"
        disabled={busy}
        required
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => pick(e.target.files[0])}
      />
      {src && (
        <>
          <small>Tap the photo to mark the area or use the centre point and adjust it.</small>
          <Pin src={src} pos={pos} move={move} />
          <button className="btn" type="button" onClick={() => move([50, 50])}>
            Mark centre
          </button>
          {pos &&
            ['Horizontal', 'Vertical'].map((k, i) => (
              <label key={k} className="care-controls">
                {k}
                <input
                  type="range"
                  value={pos[i]}
                  onChange={(e) => move(pos.map((n, j) => (i === j ? +e.target.value : n)))}
                />
              </label>
            ))}
        </>
      )}
      <Inputs fields={[note('Inspection notes')]} />
    </Form>
  )
}
export function Damage() {
  const { db, show } = useApp(),
    units = records(db, 'unit').filter((x) => ['Issued', 'In stock'].includes(x.status))
  return (
    <>
      <div className="stack panel">
        <h2>Damage review</h2>
        <p>
          Mark the area in a close-up and request a technician’s inspection. A photo cannot establish
          roadworthiness. Review stock restrictions separately in{' '}
          <a className="link" href="#batches">
            Stock batches
          </a>
          .
        </p>
        {units.length ? (
          <div>
            <button className="btn gold" onClick={() => show('Damage photo', <DamageForm units={units} />)}>
              Add inspection photo
            </button>
          </div>
        ) : (
          <a className="link" href="#serials">
            Register a tyre serial first
          </a>
        )}
      </div>
      <div className="care-fits">
        {records(db, 'damageCase').map((x) => (
          <section className="panel stack" key={x.id}>
            <b>
              {x.id} · {records(db, 'unit').find((t) => t.id === x.unit)?.serial}
            </b>
            <Pin src={x.photo} pos={[x.x, x.y]} />
            <strong>
              {x.area} · {x.symptom}
            </strong>
            <span>
              {x.date} · {x.note}
            </span>
            <b>{x.status}</b>
            {x.reviewed ? (
              <small>
                {x.reviewer} · {x.reviewed} · {x.decision}
              </small>
            ) : (
              <Act
                op="Record technician decision"
                params={{ id: x.id }}
                fields={[
                  [
                    'decision',
                    'Next step',
                    ['Further inspection', 'Repair requested', 'Replace requested', 'Refer to warranty'],
                  ],
                  note('Technician findings'),
                ]}
              />
            )}
          </section>
        ))}
      </div>
    </>
  )
}
