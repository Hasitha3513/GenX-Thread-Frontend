import { listing } from './commerce/advanced/trade.js'
import React, { useEffect, useState } from 'react'
import { ShoppingCart, ClipboardList, Scale, Check, BookOpen, ChevronDown } from 'lucide-react'
import { specifications, variantList, unknown } from './catalogue'
import { imageText, directory, models, modelName, modelPath, variantPath } from './routes'
import { Picture, SectionTitle } from './ui'
import { Notice } from './dialogs'

export function ModelPage({ model, compare, toggle, items, add }) {
  const [p, select] = useState(model)
  const [link, setLink] = useState(null)
  useEffect(() => {
    try {
      const root = JSON.parse(localStorage.getItem('hmtp:commerce:1')),
        branch = sessionStorage.getItem('hmtp:branch')
      const db = branch && branch !== 'HQ' ? root?.branches?.find((x) => x.branchId === branch) : root
      if (db) {
        const match = listing(db, p, new Date(Date.now() + 19800000).toISOString().slice(0, 10))
        setLink({ id: p.id, sku: match.state === 'Available' ? match.p.id : '' })
      }
    } catch {
      setLink(null)
    }
  }, [p])
  const storeSku = link?.id === p.id ? link.sku : !p.reference && p.construction !== unknown ? p.id : ''
  const variants = variantList(model)
  const picked = compare.includes(p.id)
  const listed = items.some((t) => t.id === p.id)
  const similar = models.filter((t) => t !== model && t.category === model.category).slice(0, 3)
  function chooseVariant(t) {
    select(t)
    history.replaceState(null, '', variantPath(t))
  }
  useEffect(() => {
    const sync = () => {
      const id = new URLSearchParams(location.search).get('variant')
      select(variantList(model).find((t) => t.id === id) || model)
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [model])
  return (
    <article className="model wrap">
      <div className="crumbs" role="navigation" aria-label="Breadcrumb">
        <a href="/">Home</a>
        <span>/</span>
        <a href={directory}>Tyre catalogue</a>
        <span>/</span>
        <span aria-current="page">{modelName(model)}</span>
      </div>
      <div className="model-info">
        <figure>
          <Picture index={p.picture} alt={imageText(p)} priority />
          <figcaption>
            {p.reference
              ? 'Reference photo. Tread and wheel appearance can vary by size.'
              : 'Tread appearance may vary by size.'}
          </figcaption>
        </figure>
        <div className="model-spec">
          <a className="kicker" href={directory + '?category=' + encodeURIComponent(p.category)}>
            <i className="slant" />
            {p.category}
          </a>
          <h1>{modelName(p)}</h1>
          {p.construction === unknown && <p>{p.description}</p>}
          {variants.length > 1 && (
            <fieldset>
              <legend>Choose a tyre size</legend>
              <div className="mobile-variants sort">
                <select
                  value={p.id}
                  aria-label="Tyre size and ply"
                  onChange={(e) => chooseVariant(variants.find((t) => t.id === e.target.value))}
                >
                  {variants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.option}
                      {t.rating !== unknown ? ' · ' + t.rating : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              <div className="options">
                {variants.map((t) => (
                  <a
                    key={t.id}
                    href={variantPath(t)}
                    aria-current={t === p ? 'true' : undefined}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      chooseVariant(t)
                    }}
                  >
                    {t.option}
                  </a>
                ))}
              </div>
            </fieldset>
          )}
          <div className="choice" aria-live="polite">
            {p.size !== unknown && (
              <strong>
                {p.option}
                {p.rating !== unknown ? ' · ' + p.rating : ''}
              </strong>
            )}
            {p.reference
              ? 'Reference model. Confirm fitment, availability and price with HMTP.'
              : 'Ask about stock and price in LKR.'}
          </div>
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
          {p.construction !== unknown && <p className="model-advice">{p.description}</p>}
          {storeSku && (
            <a className="btn ink model-store" href={'/store/?sku=' + encodeURIComponent(storeSku)}>
              <ShoppingCart />
              View in store
            </a>
          )}
          <h2>Specifications</h2>
          <dl>
            {Object.entries(specifications(p)).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <Notice />
          <a className="link source" href={p.source} target="_blank" rel="noopener noreferrer">
            <BookOpen /> {p.reference ? 'View tyre source' : 'View original HMTP listing'}
          </a>
        </div>
      </div>
      {similar.length > 0 && (
        <section className="other-patterns">
          <SectionTitle>More tyres for {p.category}</SectionTitle>
          <div>
            {similar.map((t) => (
              <a key={t.id} href={modelPath(t)}>
                <Picture index={t.picture} alt={imageText(t)} />
                {modelName(t)}
              </a>
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
