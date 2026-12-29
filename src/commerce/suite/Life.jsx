import React from 'react'
import { useApp, records, Metrics, money } from './kit'
import { lifetime } from './garage'
export function Life({ unit }) {
  const { db } = useApp(),
    l = lifetime(db, unit),
    inspections = records(db, 'inspection').filter((x) => x.unit === unit.id)
  return (
    <div className="stack">
      <Metrics
        items={[
          ['Tyre & work', money(l.cost)],
          ['Kilometres', l.km, l.km && !l.hours ? money((l.cost / l.km).toFixed(2)) + ' / km' : ''],
          ['Hours', l.hours, l.hours && !l.km ? money((l.cost / l.hours).toFixed(2)) + ' / h' : ''],
        ]}
      />
      {l.fits.map((f) => (
        <p key={f.id}>
          {records(db, 'vehicle').find((v) => v.id === f.vehicle)?.name} · {f.position} · {f.start} to{' '}
          {f.end ?? 'current'} {f.measure} · {f.note}
        </p>
      ))}
      {inspections.map((x) => (
        <div className="op-detail" key={x.id}>
          {x.date} · {x.depth} mm · {x.pressure} psi · {x.condition}
          <p>{x.note}</p>
          {x.photo && <img style={{ width: '100%' }} src={x.photo} alt="Inspection" />}
        </div>
      ))}
      {records(db, 'service')
        .filter((x) => x.unit === unit.id)
        .map((x) => (
          <p key={x.id}>
            {x.date} · {x.service} · {money(x.cost)} · {x.note}
          </p>
        ))}
    </div>
  )
}
