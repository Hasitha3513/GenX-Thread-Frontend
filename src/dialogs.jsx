import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  Search,
  ChevronRight,
  Plus,
  Minus,
  Check,
  ClipboardList,
  Copy,
  Trash2,
  Scale,
  Printer,
  MessageCircle,
  BookOpen,
  Info,
  CheckCircle2,
} from 'lucide-react'
import {
  unknown,
  storeNumber,
  itemLabel,
  filterMatches,
  catalogue,
  product,
  quoteText,
  variantList,
  specifications,
} from './catalogue'
import { Picture, Select } from './ui'
import { TyreSpecs, useBranchCatalogue } from './TreadPicker'
import { imageText, variantPath } from './routes'

export function Modal({ children, title, close, kind }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    el.querySelector('[data-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={kind}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = e.currentTarget.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button onClick={close} className="icon" aria-label="Close">
          <X />
        </button>
      </div>
      <div className="inside">{children}</div>
    </dialog>
  )
}
export function Notice() {
  return (
    <p className="notice">
      <Info />
      Check the vehicle or equipment manual and confirm the rim, axle load, speed and site conditions with a
      qualified tyre specialist before fitting.
    </p>
  )
}
export function Detail({ p: original, showProduct, toggle, compare, add, listed }) {
  const live = useBranchCatalogue(),
    p = live.find((x) => x.id === original.id)
  if (!p) return <p>This tyre is currently unavailable. Choose another model from the catalogue.</p>
  const list = variantList(p, live)
  const picked = compare.includes(p.id)
  return (
    <div className="detail-view">
      <div className="illustration">
        <Picture index={p.picture} alt={imageText(p)} />
        <small>
          {p.reference
            ? 'Reference photo. Confirm fitment, price and availability with HMTP.'
            : 'HMTP catalogue photo. Tread appearance may vary by size.'}
        </small>
      </div>
      <div>
        <div className="meta">
          {p.brand} <span>{p.category}</span>
        </div>
        <h3>
          <a href={variantPath(p)}>{p.name}</a>
        </h3>
        <a href={variantPath(p)} className="link details-link">
          Full specifications
        </a>
        <p>{p.description}</p>
        <TyreSpecs p={p} />
        {list.length > 1 && (
          <fieldset>
            <legend>Sizes in this catalogue</legend>
            <div className="options">
              {list.map((t) => (
                <button key={t.id} onClick={() => showProduct(t.id)} aria-pressed={t.id === p.id}>
                  {t.option}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <dl>
          {Object.entries(specifications(p)).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <a className="link source" href={p.source} target="_blank" rel="noopener noreferrer">
          <BookOpen /> {p.reference ? 'View tyre source' : 'View original HMTP listing'}
        </a>
        <Notice />
        <p className="price-note">Request current pricing and availability in LKR.</p>
        <div className="actions">
          <button className="btn primary" onClick={() => add(p.id)}>
            <ClipboardList />
            {listed ? 'View Quote' : 'Add to Quote'}
          </button>
          <button className="btn border" aria-pressed={picked} onClick={() => toggle(p.id)}>
            {picked ? <Check /> : <Scale />}
            {picked ? 'Selected' : 'Compare'}
          </button>
        </div>
      </div>
    </div>
  )
}
export function SearchView({ showProduct, shop, open }) {
  const [q, set] = useState('')
  const results = filterMatches({ q })
  return (
    <>
      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault()
          shop({ q: q.trim() })
        }}
      >
        <Search />
        <input
          type="search"
          data-focus
          placeholder="Tyre size, model, brand or machine"
          aria-label="Search by size, model, brand or machine"
          maxLength={80}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </form>
      <p className="search-label" role="status">
        {q ? results.length + ' matching variants' : 'Browse tyre sizes'}
      </p>
      <div className="found">
        {results.slice(0, 7).map((p) => (
          <button key={p.id} onClick={() => showProduct(p.id)}>
            <Picture index={p.picture} alt={imageText(p)} />
            <span>
              {p.brand} {p.name}
              <small>
                {p.category} · {p.size}
                {p.rating !== unknown && ' · ' + p.rating}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!results.length && <p>No results. Try a marking like 17.5X25 or the name of a machine.</p>}
      </div>
      {!results.length && (
        <button className="btn primary full" onClick={() => open('request', { mark: q.trim() })}>
          Request this tyre from HMTP
        </button>
      )}
      {!!results.length && (
        <button className="btn ink full" onClick={() => shop({ q: q.trim() })}>
          Show results in catalogue
        </button>
      )}
    </>
  )
}
export function Comparison({ compare, add, toggle, showProduct, shop }) {
  const list = compare.map(product)
  const rows = list.map(specifications)
  const keys = [...new Set(rows.flatMap(Object.keys))]
  return (
    <>
      <p>
        Compare up to three exact tyre sizes. A dash means the selected listing has no value for that field.
      </p>
      {list.length < 3 && (
        <Select
          label="Add a tyre"
          blank="Select brand, pattern and size"
          value=""
          options={catalogue
            .filter((p) => !compare.includes(p.id))
            .map((p) => itemLabel(p))
            .sort()}
          change={(value) => {
            const p = catalogue.find((t) => itemLabel(t) === value)
            if (p) toggle(p.id)
          }}
        />
      )}
      {list.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <td></td>
                  {list.map((p) => (
                    <th key={p.id} scope="col">
                      <button className="remove" onClick={() => toggle(p.id)} aria-label={'Remove ' + p.name}>
                        <X />
                      </button>
                      <button onClick={() => showProduct(p.id)} className="tablepic">
                        <Picture index={p.picture} alt={imageText(p)} />
                        {p.brand} {p.name}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    {rows.map((d, i) => (
                      <td key={i}>{d[k] || '—'}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td></td>
                  {list.map((p) => (
                    <td key={p.id}>
                      <button className="btn primary small" onClick={() => add(p.id)}>
                        Quote
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <Notice />
        </>
      ) : (
        <div className="empty">
          <Scale />
          <h3>Choose tyres to compare</h3>
          <button className="btn border" onClick={() => shop({})}>
            Browse catalogue
          </button>
        </div>
      )}
    </>
  )
}

export function Quote({ items, setItems, shop, add }) {
  const [note, edit] = useState('')
  const [copied, confirm] = useState('')
  const text = quoteText(items, note)
  useEffect(() => {
    confirm('')
  }, [text])
  const setQty = (id, qty) =>
    setItems(items.map((t) => (t.id === id ? { ...t, qty: Math.max(1, Math.min(999, qty)) } : t)))
  const remove = (id) => setItems(items.filter((t) => t.id !== id))
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      confirm('Request copied. Paste it into your message to the supplier.')
    } catch {
      const el = document.getElementById('draft')
      el.focus()
      el.select()
      confirm('Select Copy on your device to copy the highlighted request.')
    }
  }
  return (
    <div className="quote-body">
      <p>Choose your tyres and quantities to prepare a price and availability request.</p>
      <Select
        label="Add a tyre"
        value=""
        blank="Choose a model and size"
        options={catalogue
          .filter((p) => !items.some((i) => i.id === p.id))
          .map((p) => itemLabel(p))
          .sort()}
        change={(v) => {
          const p = catalogue.find((p) => v === itemLabel(p))
          if (p) add(p.id)
        }}
      />
      {items.length === 0 ? (
        <div className="empty">
          <ClipboardList />
          <h3>Your quote list is empty</h3>
          <button className="btn primary" onClick={() => shop({})}>
            Browse Tyres
          </button>
        </div>
      ) : (
        <>
          <div className="line-items">
            {items.map(({ id, qty }) => {
              const p = product(id)
              return (
                <div className="line-item" key={id}>
                  <Picture index={p.picture} alt={imageText(p)} />
                  <strong>
                    {p.brand} {p.name}
                    <small>
                      {p.size}
                      {p.rating !== unknown && ' · ' + p.rating}
                    </small>
                  </strong>
                  <div className="qty">
                    <button
                      disabled={qty === 1}
                      aria-label={'Decrease ' + p.name}
                      onClick={() => setQty(id, qty - 1)}
                    >
                      <Minus />
                    </button>
                    <input
                      type="number"
                      aria-label={'Quantity of ' + p.name}
                      min="1"
                      max="999"
                      value={qty}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setQty(id, Math.trunc(Number(e.target.value)))}
                    />
                    <button
                      disabled={qty === 999}
                      aria-label={'Increase ' + p.name}
                      onClick={() => setQty(id, qty + 1)}
                    >
                      <Plus />
                    </button>
                  </div>
                  <button className="remove" onClick={() => remove(id)} aria-label={'Remove ' + p.name}>
                    <Trash2 />
                  </button>
                </div>
              )
            })}
          </div>
          <label className="notes">
            Machine and delivery details (optional)
            <textarea
              maxLength={500}
              rows={2}
              value={note}
              onChange={(e) => edit(e.target.value)}
              placeholder="Machine model, work site and delivery town"
            />
          </label>
          <p className="label">Your request</p>
          <textarea
            id="draft"
            readOnly
            value={text}
            rows={Math.min(10, items.length + 5)}
            aria-label="Quote request text"
          />
          <p className="notice">
            <Info />
            {storeNumber
              ? 'Review your request in WhatsApp before sending.'
              : 'Choose the supplier in WhatsApp or copy the request to share it. Nothing is sent automatically.'}
          </p>
          <div className="actions">
            <a
              href={'https://wa.me/' + storeNumber + '?text=' + encodeURIComponent(text)}
              className="btn primary"
              rel="noreferrer"
              target="_blank"
            >
              <MessageCircle />
              WhatsApp HMTP
            </a>
            <button className="btn border" onClick={copy}>
              <Copy />
              Copy
            </button>
            <button className="btn border" onClick={() => window.print()}>
              <Printer />
              Print
            </button>
          </div>
          <output role="status">{copied}</output>
        </>
      )}
      <pre className="printonly">{text}</pre>
    </div>
  )
}

const lessons = [
  [
    'Size',
    'Read the sidewall',
    'Start with the complete marking on the existing tyre. In 23.5R25, 23.5 is the nominal width in inches, R means radial construction and 25 is the rim diameter in inches. Metric sizes use a different format.',
  ],
  [
    'Tread',
    'Match the job',
    'In off-road tread codes, L refers to loader service, G to grader work and E to earthmoving. L-3 denotes standard tread depth, L-4 deep tread and L-5 extra-deep tread. Check the specific tyre’s application before choosing.',
  ],
  [
    'Work site',
    'Check the operating limits',
    'Collect the machine model, axle position, load, travel speed and distance per cycle. Tell the supplier whether the machine works on rock, mud or a paved yard. Confirm the correct load and heat ratings for that work cycle.',
  ],
]
export function Guide({ shop }) {
  const [n, set] = useState(0)
  return (
    <div className="guide-body">
      <div className="options">
        {lessons.map(([tab], i) => (
          <button key={tab} onClick={() => set(i)} aria-pressed={i === n}>
            {tab}
          </button>
        ))}
      </div>
      <div className={'diagram lesson' + n} key={n}>
        {n === 0 ? (
          <div>
            <span>
              23.5<small>Width</small>
            </span>
            <span>
              R<small>Radial</small>
            </span>
            <span>
              25<small>Rim</small>
            </span>
          </div>
        ) : n === 1 ? (
          <div>
            {['L-3', 'L-4', 'L-5'].map((v, i) => (
              <span key={v}>
                {v}
                <small>{['Standard', 'Deep', 'Extra deep'][i]}</small>
              </span>
            ))}
          </div>
        ) : (
          <CheckCircle2 />
        )}
      </div>
      <h3>{lessons[n][1]}</h3>
      <p>{lessons[n][2]}</p>
      <Notice />
      <a
        className="source link"
        target="_blank"
        rel="noreferrer"
        href="https://business.michelinman.com/tips-advice/off-road/how-to-choose-off-road-tires"
      >
        <BookOpen />
        Michelin off-road tyre guide
      </a>
      <div className="actions">
        <button className="btn primary" onClick={() => (n < 2 ? set(n + 1) : shop({}))}>
          {n < 2 ? 'Next topic' : 'Browse all tyres'}
        </button>
        {n === 0 && (
          <button className="btn border" onClick={() => shop({ category: 'Wheel Loaders' })}>
            Browse loader tyres
          </button>
        )}
      </div>
    </div>
  )
}
