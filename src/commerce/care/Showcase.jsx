import React, { useEffect, useRef, useState } from 'react'
import { Rotate3d, FileText, CarFront, Pause, Play } from 'lucide-react'
import { useApp, Field, Form } from '../context'
import { dateKey, label } from '../domain'
import { frames, packFrames } from './assets'
import { grades, manufacturerDocs, latestSpin } from './resources'
import { Act, when, num } from '../suite/kit'
import { records } from '../suite/core'
const photos = Array.from({ length: 114 }, (_, i) => '/spin/' + i + '.webp')
function usePhotos(record) {
  const [list, set] = useState([])
  useEffect(() => {
    let urls = [],
      live = true
    set([])
    if (record)
      frames(record.key)
        .then((files) => {
          if (live && files?.length === record.count) {
            urls = files.map((f) => URL.createObjectURL(f))
            set(urls)
          }
        })
        .catch(() => {})
    return () => {
      live = false
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [record?.key])
  return list
}
function Spin({ list, source }) {
  const [index, go] = useState(0),
    [play, start] = useState(false),
    drag = useRef(null)
  const count = list.length
  const wrap = (i) => ((i % count) + count) % count
  useEffect(() => {
    if (!play) return
    const id = setInterval(() => go((i) => (i + 1) % count), Math.max(55, 5200 / count))
    return () => clearInterval(id)
  }, [play, count])
  return (
    <div className="stack">
      <small>{source}</small>
      <div
        className="care-spin"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start(false)
          drag.current = [e.clientX, index]
        }}
        onPointerMove={(e) => {
          if (drag.current)
            go(
              wrap(
                drag.current[1] +
                  Math.round(((e.clientX - drag.current[0]) * count) / e.currentTarget.clientWidth),
              ),
            )
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <img draggable="false" src={list[wrap(index)]} alt={'Turntable frame ' + (wrap(index) + 1)} />
      </div>
      <div className="care-controls">
        <button
          type="button"
          className="btn"
          aria-label={play ? 'Pause spin' : 'Play spin'}
          onClick={() => start(!play)}
        >
          {play ? <Pause /> : <Play />}
        </button>
        <input
          aria-label="Viewing angle"
          type="range"
          min="0"
          max={count - 1}
          value={wrap(index)}
          onChange={(e) => {
            start(false)
            go(+e.target.value)
          }}
        />
        <b>{Math.round((360 * wrap(index)) / count)}°</b>
      </div>
      <small>Drag across the tyre or move the slider to rotate.</small>
    </div>
  )
}
const presets = { car: [23.6, 70.5, 16.7], freight: [32.5, 75, 11.6], quarry: [33.6, 68.5, 22.6] }
function Preview({ p, front }) {
  const initial = /Truck|Bus|Trailer/.test(p.category)
    ? 'freight'
    : /Loader|Dump|Excavator|Grader|Tractor/.test(p.category)
      ? 'quarry'
      : 'car'
  const [kind, change] = useState(initial),
    [url, load] = useState(''),
    [pos, place] = useState(presets[initial]),
    [show, toggle] = useState(true),
    [mode, switchTo] = useState(front ? 'product' : 'sample')
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  const [left, top, width] = pos
  return (
    <div className="stack">
      <small>
        Visual mock-up · {p.name}. Use a side-on vehicle photo. The overlay does not confirm fitment.
      </small>
      <div className="two">
        <Field
          title="Vehicle scene"
          options={Object.entries({ car: 'Car', quarry: 'Dump truck', freight: 'Road truck' })}
          value={kind}
          onChange={(e) => {
            change(e.target.value)
            place(presets[e.target.value])
            load('')
          }}
        />
        <Field
          title="Use my photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files[0]
            if (f) {
              load(URL.createObjectURL(f))
              place([50, 65, 21])
            }
            e.target.value = ''
          }}
        />
      </div>
      <div
        className="care-scene"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          place([
            Math.round((100 * (e.clientX - r.left)) / r.width),
            Math.round((100 * (e.clientY - r.top)) / r.height),
            width,
          ])
        }}
      >
        <img src={url || '/fit/' + kind + '/scene.webp'} alt="Vehicle side view" />
        {show && (
          <img
            draggable="false"
            alt="Wheel placement"
            style={{ left: left + '%', top: top + '%', width: width + '%' }}
            src={mode === 'sample' ? '/fit/' + kind + '/0.webp' : front || p.picture}
          />
        )}
      </div>
      <small>Tap a wheel centre to move the overlay. Vehicle uploads stay in this preview.</small>
      <Field
        title="Overlay"
        options={[
          ['sample', 'Generic wheel'],
          ['product', front ? 'Product · first frame' : 'Product · catalogue photo'],
        ]}
        value={mode}
        onChange={(e) => switchTo(e.target.value)}
      />
      {['Horizontal', 'Vertical', 'Diameter'].map((name, i) => (
        <label key={name} className="care-controls">
          {name}
          <input
            type="range"
            min={i === 2 ? 4 : 0}
            max={i === 2 ? 80 : 100}
            value={pos[i]}
            onChange={(e) => place(pos.map((n, j) => (i === j ? +e.target.value : n)))}
          />
          <b>{pos[i]}%</b>
        </label>
      ))}
      <button type="button" className="btn" onClick={() => toggle(!show)}>
        {show ? 'Show original' : 'Show overlay'}
      </button>
    </div>
  )
}
function Documents({ p, manage = false }) {
  const { db } = useApp()
  const docs = manufacturerDocs(db, p.id)
  const latest = docs.find((x) => x.docType === 'Tyre label')
  return (
    <div className="stack">
      {latest && (
        <div className="care-grades">
          {[
            ['Wet grip', latest.grip],
            ['Efficiency', latest.efficiency],
            ['External noise', latest.noise + ' dB'],
          ].map(([name, value]) => (
            <div key={name}>
              <small>{name}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
      {docs.map((d) => (
        <div className="between wrap" key={d.id}>
          <div>
            <a href={d.link} className="link" target="_blank" rel="noreferrer">
              {d.title} ↗
            </a>
            <small>
              {' '}
              · {d.docType} · {d.verified}
            </small>
          </div>
          {manage && <Act op="Withdraw document" params={{ id: d.id }} />}
        </div>
      ))}
      {!docs.length && manage && <small>No published documents for this size.</small>}
    </div>
  )
}
export function Showcase({ p, manage = false }) {
  const { db } = useApp(),
    [tab, choose] = useState('')
  const record = latestSpin(db, p.id),
    list = usePhotos(record)
  return (
    <div className="stack">
      <div className="care-actions">
        {[
          [Rotate3d, '360° view'],
          [CarFront, 'Vehicle preview'],
        ].map(([Icon, title]) => (
          <button
            type="button"
            className="btn"
            key={title}
            aria-pressed={tab === title}
            onClick={() => choose(tab === title ? '' : title)}
          >
            <Icon />
            {title}
          </button>
        ))}
      </div>
      {tab === '360° view' && (
        <Spin
          key={list.length}
          list={list.length ? list : photos}
          source={
            list.length
              ? label(p) + ' · Product photos'
              : (record ? 'Local frames unavailable. ' : '') + 'HMTP demonstration wheel · generic 3D model'
          }
        />
      )}
      {tab === 'Vehicle preview' && <Preview p={p} front={list[0]} />}
      <Documents p={p} manage={manage} />
    </div>
  )
}
function AddDocument({ sku }) {
  const { run } = useApp(),
    [type, set] = useState('Specification')
  return (
    <Form
      button="Publish document"
      submit={(a) =>
        run({ ...a, type: 'operation', op: 'Publish tyre document', sku }, 'Published to the store')
      }
    >
      <Field
        name="docType"
        title="Document type"
        value={type}
        onChange={(e) => set(e.target.value)}
        options={['Specification', 'Tyre label', 'Warranty', 'Fitment guide']}
      />
      <Field name="title" title="Manufacturer and title" required maxLength="120" />
      <Field name="link" title="Manufacturer URL" type="url" placeholder="https://" required />
      <Field
        name="verified"
        title="Checked on"
        type="date"
        required
        defaultValue={dateKey()}
        max={dateKey()}
      />
      {type === 'Tyre label' && (
        <>
          <small>
            Copy the published label for this exact SKU. Check all three values against the linked document.
          </small>
          <div className="two">
            {[
              ['grip', 'Wet grip'],
              ['efficiency', 'Fuel efficiency'],
            ].map(([name, title]) => (
              <Field
                key={name}
                name={name}
                title={title}
                required
                options={[['', 'Select class'], ...grades]}
              />
            ))}
          </div>
          <Field title="External rolling noise (dB)" name="noise" type="number" min="1" max="200" required />
        </>
      )}
    </Form>
  )
}
function PhotoInput({ p }) {
  const { db, run, notify } = useApp(),
    [busy, set] = useState(false)
  const prev = latestSpin(db, p.id)
  async function upload(files) {
    if (!files.length) return
    set(true)
    const key = crypto.randomUUID()
    try {
      const list = await packFrames(files)
      await frames(key, list)
      if (
        !(await run(
          { type: 'operation', op: 'Publish turntable', sku: p.id, key, count: list.length },
          'Turntable published',
        ))
      )
        await frames(key, null)
      else if (prev) await frames(prev.key, null)
    } catch (e) {
      notify(e.message || 'Check files and browser storage space.', true)
    } finally {
      set(false)
    }
  }
  return (
    <div className="stack">
      <h3>360° product photography</h3>
      <small>
        Upload 4–120 numbered views in order, starting with the side view. Replaces this size’s previous
        sequence on this browser. Transparent backgrounds work best for previews.
      </small>
      <Field
        type="file"
        title={busy ? 'Preparing frames…' : 'Import turntable photos'}
        accept="image/png,image/webp,image/jpeg"
        multiple
        disabled={busy}
        onChange={(e) => {
          upload(Array.from(e.target.files))
          e.target.value = ''
        }}
      />
      {prev && (
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            if (
              confirm('Remove the local turntable photos?') &&
              (await run({ type: 'operation', op: 'Remove turntable', id: prev.id }, 'Removed'))
            )
              await frames(prev.key, null)
          }}
        >
          Remove {prev.count} frames
        </button>
      )}
    </div>
  )
}
export function Library() {
  const { db, user, show } = useApp(),
    [sku, set] = useState(''),
    [q, search] = useState('')
  const list = db.products.filter((p) => [label(p), p.id].join(' ').toLowerCase().includes(q.toLowerCase()))
  const p = list.find((x) => x.id === sku) || list[0],
    manage = user.role === 'Manager'
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="between wrap">
          <h2>Product library</h2>
          <small>{records(db, 'tyreDocument').filter((r) => !r.withdrawn).length} published documents</small>
        </div>
        <div className="two">
          <Field title="Search catalogue" type="search" value={q} onChange={(e) => search(e.target.value)} />
          <Field
            title="Product & size"
            disabled={!p}
            value={p?.id || ''}
            onChange={(e) => set(e.target.value)}
            options={list.map((x) => [x.id, label(x)])}
          />
        </div>
      </section>
      {p ? (
        <div className="two">
          <section className="panel stack">
            <div className="row">
              <img width="76" src={p.picture} alt="" />
              <div>
                <small>{p.id}</small>
                <h3>{label(p)}</h3>
              </div>
            </div>
            <Showcase key={p.id} p={p} manage={manage} />
          </section>
          {manage && (
            <section className="panel stack">
              <h3>Manufacturer documents</h3>
              <small>Publish a specification, tyre label, warranty or fitment guide on this product.</small>
              <button
                className="btn gold"
                onClick={() => show('Manufacturer document', <AddDocument sku={p.id} />)}
              >
                <FileText />
                Add document
              </button>
              {p.active && !p.verify && (
                <>
                  <h3>Vehicle fitment</h3>
                  <small>
                    Check the trim, axle and size against a manufacturer reference. Published matches appear
                    in the store vehicle finder.
                  </small>
                  <Act
                    op="Verify fitment"
                    params={{ sku: p.id }}
                    info={<strong>{label(p)}</strong>}
                    fields={[
                      ['make', 'Make', 'text'],
                      ['model', 'Vehicle model', 'text'],
                      num('year', 'First model year', undefined, 1900, 2100),
                      [
                        'through',
                        'Through year (optional)',
                        'number',
                        '',
                        { min: 1900, max: 2100, optional: true },
                      ],
                      ['variant', 'Variant / trim', 'text'],
                      ['axle', 'Axle', ['Front', 'Rear', 'Trailer']],
                      ['source', 'Manufacturer reference', 'text'],
                      when('verified', 'Checked on', dateKey(), { max: dateKey() }),
                    ]}
                  />
                  {records(db, 'fitment')
                    .filter((r) => r.active && r.sku === p.id)
                    .map((r) => (
                      <div className="between wrap" key={r.id}>
                        <small>
                          {r.make} {r.model} · {r.year}–{r.through} · {r.variant} · {r.axle}
                        </small>
                        <Act op="Withdraw fitment" params={{ id: r.id }} />
                      </div>
                    ))}
                </>
              )}
              <PhotoInput key={p.id} p={p} />
            </section>
          )}
        </div>
      ) : (
        <p>No matching product.</p>
      )}
    </div>
  )
}
