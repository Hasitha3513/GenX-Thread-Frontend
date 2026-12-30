import { device } from './services/storage/browser.js'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { Scale, X } from 'lucide-react'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow/latin-800.css'
import './style.css'
import './motion.css'
import './world.css'
import { World } from './World'
import { Request } from './Request'
import { FilmPlayer } from './Films'
import { Hero } from './Motion'
import { Season } from './seasons/Season'
import { Quarry, Contact } from './Quarry'
import { product } from './catalogue'
import { vehiclePages, variantPath, imageText, directory, modelForPath, normalizePath } from './routes'
import { ModelPage } from './ModelPage'
import './pages.css'
import { Header, Finder, Machinery, Brands, Catalogue, Logo } from './ui'
import { Modal, Detail, SearchView, Comparison, Quote, Guide } from './dialogs'

function stored(key) {
  try {
    const items = JSON.parse(device.read('hmt:' + key))
    if (!Array.isArray(items)) return []
    if (key === 'quote')
      return items.filter((i) => i && product(i.id) && Number.isInteger(i.qty) && i.qty > 0 && i.qty <= 999)
    return items.filter(product).slice(0, 3)
  } catch {
    return []
  }
}
function useSaved(key) {
  const [value, set] = useState(null)
  useEffect(() => {
    if (value === null) {
      set(stored(key))
      return
    }
    try {
      device.write('hmt:' + key, JSON.stringify(value))
    } catch {}
  }, [value, key])
  return [value ?? [], set]
}
const title = {
  search: 'Search Tyres',
  request: 'Request any tyre',
  film: 'HMTP films',
  compare: 'Compare Tyres',
  quote: 'Get a Quote',
  detail: 'Tyre Details',
  guide: 'Tyre Guide',
}
export function App({ path }) {
  const model = modelForPath(path)
  const full = path === directory
  const vehicle = vehiclePages.find((v) => v.path === path)
  const home = !vehicle && !model && !full
  const [dialog, setDialog] = useState(null)
  const [filters, setFilters] = useState({})
  const [compare, setCompare] = useSaved('compare')
  const [items, setItems] = useSaved('quote')
  const [alert, warn] = useState('')
  const timer = useRef()
  const prevHash = useRef('')
  const open = (kind, id) => {
    if (kind !== 'detail' && location.hash.startsWith('#tyre/'))
      history.replaceState(null, '', location.pathname + location.search + prevHash.current)
    setDialog(kind ? { kind, id } : null)
    warn('')
  }
  const close = () => open(null)
  const shop = (choice) => {
    close()
    if (model || vehicle) {
      const params = new URLSearchParams(choice)
      location.assign(directory + (params.size ? '?' + params : ''))
      return
    }
    setFilters(choice)
    history.replaceState(null, '', (full ? directory : '') + '#tyres')
    requestAnimationFrame(() => document.getElementById('tyres').scrollIntoView())
  }
  const showProduct = (id) => {
    if (!location.hash.startsWith('#tyre/')) prevHash.current = location.hash
    history.replaceState(null, '', '#tyre/' + id)
    open('detail', id)
  }
  useEffect(() => {
    if (full) {
      const params = new URLSearchParams(location.search)
      const keys = ['q', 'category', 'size', 'brand', 'construction', 'code', 'tread', 'season']
      setFilters(Object.fromEntries(keys.filter((k) => params.has(k)).map((k) => [k, params.get(k)])))
    }
    function sync() {
      if (location.hash.startsWith('#tyre/')) {
        const id = location.hash.slice(6)
        if (product(id)) open('detail', id)
      } else {
        setDialog(null)
        if (location.hash)
          document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
      }
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      clearTimeout(timer.current)
    }
  }, [])
  function add(id) {
    if (!items.some((i) => i.id === id)) setItems([...items, { id, qty: 1 }])
    open('quote')
  }
  function toggle(id) {
    if (compare.includes(id)) setCompare(compare.filter((i) => i !== id))
    else if (compare.length < 3) setCompare([...compare, id])
    else {
      warn('Three tyres selected. Remove one from Compare to add another.')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => warn(''), 3600)
    }
  }
  const count = items.reduce((v, t) => v + t.qty, 0)
  return (
    <>
      <a className="skip" href={model ? directory : '#tyres'}>
        Skip to catalogue
      </a>
      <div id="home" />
      <Header home={home} open={open} shop={shop} compareCount={compare.length} qty={count} />
      <main className={home ? undefined : 'subpage'}>
        {!home && <Season placement="ribbon" />}
        {vehicle ? (
          <section id="tyres" className="wrap vehicle-guide">
            <a href={directory}>← Tyre catalogue</a>
            <h1>{vehicle.category} tyres</h1>
            <p>
              Compare tyre sizes for {vehicle.category.toLowerCase()}. Confirm the sidewall and axle with HMTP
              before ordering.
            </p>
            <div>
              {vehicle.variants.map((p) => (
                <a key={p.id} href={variantPath(p)}>
                  <img src={p.picture} alt={imageText(p)} loading="lazy" />
                  <span>
                    <strong>
                      {p.size} · {p.rating}
                    </strong>
                    {p.brand} {p.name}
                  </span>
                </a>
              ))}
            </div>
          </section>
        ) : model ? (
          <ModelPage model={model} {...{ items, compare, toggle, add }} />
        ) : (
          <>
            {home && (
              <>
                <Hero open={open} shop={shop} />
                <World shop={shop} open={open} suspended={!!dialog} />
                <Finder shop={shop} open={open} />
                <Machinery shop={shop} />
                <Brands shop={shop} />
              </>
            )}
            <Catalogue
              full={full}
              open={open}
              {...{ filters, setFilters, shop, showProduct, toggle, compare }}
            />
            {full && (
              <section className="wrap vehicle-guide">
                <h2>Tyres by vehicle</h2>
                <div>
                  {vehiclePages.map((v) => (
                    <a key={v.path} href={v.path}>
                      {v.category} →
                    </a>
                  ))}
                </div>
              </section>
            )}
            {home && <Quarry shop={shop} />}
          </>
        )}
        <Contact />
      </main>
      <footer>
        <div className="wrap">
          <div>
            <Logo />
            <p>
              Heavy Machinery Tyre Point
              <br />
              Colombo 15, Sri Lanka
            </p>
          </div>
          <div>
            <strong>Catalogue</strong>
            <a href={directory}>All tyres</a>
            <a href="/#machinery">Machinery</a>
            <a href="/#brands">Brands</a>
          </div>
          <div>
            <strong>Tyre tools</strong>
            <button onClick={() => open('request')}>Request any tyre</button>
            <button onClick={() => open('guide')}>Tyre guide</button>
            <button onClick={() => open('compare')}>Compare tyres</button>
            <button onClick={() => open('quote')}>Get a quote</button>
          </div>
          <div>
            <strong>Contact HMTP</strong>
            <a href="mailto:hmtp15@gmail.com">hmtp15@gmail.com</a>
            <a href="tel:+94112525283">+94 112 525 283</a>
            <a href="tel:+94114563573">+94 114 563 573</a>
            <a href="tel:+94777617288">M.N.M. Firaz · +94 777 617 288</a>
            <a href="tel:+94774396897">B.F.M. Shamraz · +94 774 396 897</a>
          </div>
        </div>
      </footer>
      {compare.length > 0 && !dialog && (
        <div className="compare-float">
          <button onClick={() => open('compare')}>
            <Scale />
            Compare ({compare.length}/3)
          </button>
          <button aria-label="Clear comparison" onClick={() => setCompare([])}>
            <X />
          </button>
        </div>
      )}
      {dialog && (
        <Modal kind={dialog.kind} key={dialog.kind} title={title[dialog.kind]} close={close}>
          {dialog.kind === 'detail' && (
            <Detail
              p={product(dialog.id)}
              {...{ showProduct, compare, toggle, add }}
              listed={items.some((i) => i.id === dialog.id)}
            />
          )}
          {dialog.kind === 'compare' && <Comparison {...{ compare, add, toggle, showProduct, shop }} />}
          {dialog.kind === 'quote' && <Quote {...{ items, setItems, shop, add }} />}
          {dialog.kind === 'search' && <SearchView {...{ showProduct, shop, open }} />}
          {dialog.kind === 'film' && <FilmPlayer initial={dialog.id} />}
          {dialog.kind === 'request' && <Request context={dialog.id} />}
          {dialog.kind === 'guide' && <Guide shop={shop} />}
          {alert && (
            <div className="toast" role="alert">
              {alert}
            </div>
          )}
        </Modal>
      )}
      {!dialog && alert && (
        <div className="toast" role="alert">
          {alert}
        </div>
      )}
    </>
  )
}
if (!import.meta.env.SSR) {
  const root = document.getElementById('root')
  const view = <App path={normalizePath(location.pathname)} />
  if (root.hasChildNodes()) hydrateRoot(root, view)
  else createRoot(root).render(view)
}
