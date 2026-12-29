import React, { useState } from 'react'
import { ScanLine, CarFront, Route, ChevronRight } from 'lucide-react'
import { useApp } from '../context'
import { featureChoices } from '../../tyreProfile'
import { Reader } from './Reader'
import { vehicleRows, narrow, sizeKey, roadOptions } from './matching'
import { t } from '../suite/locale'
import './care.css'
const fields = [
  ['make', 'Make'],
  ['model', 'Model'],
  ['year', 'Year'],
  ['variant', 'Variant / trim'],
  ['axle', 'Axle'],
]
export function Dropdown({ title, items, value, onChange, blank = 'Choose' }) {
  return (
    <label className="field">
      {title}
      <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{blank}</option>
        {[...new Set(items)].sort().map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
function Vehicle({ apply }) {
  const { db, close } = useApp(),
    [criteria, set] = useState({})
  const [demo, tryDemo] = useState(false)
  const verified = vehicleRows(db)
  const samples =
    demo && !verified.length
      ? db.products
          .filter((p) => p.active && !p.verify)
          .slice(0, 2)
          .map((p, i) => ({
            id: 'example-' + i,
            sku: p.id,
            size: p.size,
            make: 'Demo make',
            model: 'Sample machine',
            year: 2024,
            through: 2026,
            variant: i ? 'B' : 'A',
            axle: 'Front',
            source: 'Example only',
            verified: 'Not a fitment approval',
          }))
      : []
  const rows = verified.length ? verified : samples,
    matched = narrow(rows, criteria)
  if (!rows.length)
    return (
      <div className="stack">
        <p>
          There are no verified vehicle mappings for this branch. Use the size on your vehicle placard or
          request a fitment review.
        </p>
        <button
          className="btn gold"
          onClick={() => {
            close()
            const target = document.getElementById('verified-vehicle')
            if (target) {
              target.open = true
              target.scrollIntoView({ block: 'center' })
            }
          }}
        >
          Open fitment request
        </button>
        {db.products.some((p) => p.active && !p.verify) && (
          <button className="btn" onClick={() => tryDemo(true)}>
            Try an example vehicle
          </button>
        )}
      </div>
    )
  return (
    <div className="stack">
      {samples.length > 0 && <small>Fictional vehicle for a walkthrough. No fitment is verified.</small>}
      <div className="two">
        {fields.map(([k, title], i) => {
          const prev = Object.fromEntries(fields.slice(0, i).map(([key]) => [key, criteria[key]]))
          const choices = narrow(rows, prev).flatMap((x) =>
            k === 'year'
              ? Array.from({ length: (x.through || x.year) - x.year + 1 }, (_, i) => x.year + i)
              : [x[k]],
          )
          return (
            <Dropdown
              key={k}
              title={title}
              value={criteria[k]}
              items={choices}
              onChange={(v) => set({ ...prev, [k]: v })}
            />
          )
        })}
      </div>
      {criteria.year && criteria.model && criteria.make && (
        <>
          <strong>
            {matched.length} {samples.length ? 'examples' : 'verified fitments'}
          </strong>
          {matched.map((x) => (
            <button
              className="btn care-match"
              key={x.id}
              onClick={() =>
                apply(
                  [x.sku],
                  (samples.length ? 'Example only · ' : '') +
                    x.make +
                    ' ' +
                    x.model +
                    ' · ' +
                    x.variant +
                    ' · ' +
                    x.axle,
                )
              }
            >
              <span>
                {x.variant} · {x.axle} · {x.size}
                <small>
                  {x.source} · {x.verified}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
          <small>Match your trim and axle. Check your vehicle placard before ordering.</small>
        </>
      )}
    </div>
  )
}
function Road({ apply }) {
  const { db } = useApp(),
    [surface, pick] = useState(''),
    [vehicle, choose] = useState(''),
    [size, update] = useState('')
  const options = roadOptions(db.products, surface, vehicle, size)
  return (
    <div className="stack">
      <Dropdown title="Driving surface" items={featureChoices.terrain} value={surface} onChange={pick} />
      <div className="two">
        <Dropdown
          title="Vehicle type"
          items={db.products.filter((p) => p.active).map((p) => p.category)}
          value={vehicle}
          onChange={choose}
          blank="All types"
        />
        <label className="field">
          Size (optional)
          <input value={size} onChange={(e) => update(e.target.value)} />
        </label>
      </div>
      {surface && (
        <>
          {[
            ['exact', 'Tagged for this surface'],
            ['suggestions', 'Related applications'],
          ].map(
            ([key, title]) =>
              options[key].length > 0 && (
                <button
                  className="btn care-match"
                  key={key}
                  onClick={() =>
                    apply(
                      options[key].map((p) => p.id),
                      surface + ' · ' + title,
                    )
                  }
                >
                  {title} · {options[key].length} variants
                  <ChevronRight />
                </button>
              ),
          )}
          {!options.exact.length && !options.suggestions.length && (
            <p>No options for these filters. Try a different size or ask HMTP.</p>
          )}
          <small>
            Related applications use vehicle categories only. Confirm the terrain specification and fitment
            with HMTP.
          </small>
        </>
      )}
    </div>
  )
}
function Size({ apply }) {
  const { db } = useApp(),
    [query, change] = useState('')
  return (
    <>
      <Reader
        use={({ size }) => {
          const sku = db.products
            .filter((p) => p.active && sizeKey(p.size) === sizeKey(size))
            .map((p) => p.id)
          if (sku.length) apply(sku, 'Sidewall · ' + size)
          else change(size)
        }}
      />
      {query && <p role="status">No exact match for {query}. Check the size or request fitment.</p>}
    </>
  )
}
export function FinderTools({ set, selection }) {
  const { show, close } = useApp()
  function apply(ids, title) {
    close()
    set({ assisted: { ids, title } })
  }
  return (
    <>
      <div className="care-tools">
        {[
          [ScanLine, 'Scan sidewall', Size],
          [CarFront, 'Match my vehicle', Vehicle],
          [Route, 'Choose by surface', Road],
        ].map(([Icon, name, View]) => (
          <button key={name} onClick={() => show(t(name), <View apply={apply} />)}>
            <Icon />
            <span>{t(name)}</span>
            <ChevronRight />
          </button>
        ))}
      </div>
      {selection && (
        <div className="care-current">
          <b>{selection.title}</b>
          <button className="link" onClick={() => set({})}>
            Clear selection
          </button>
        </div>
      )}
    </>
  )
}
