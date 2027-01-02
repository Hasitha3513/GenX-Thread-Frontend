import { storedWorkspace, tab } from './services/storage/browser.js'
import { TreadPicker, TyreBits, useBranchCatalogue } from './TreadPicker'
import { treads, seasons } from './tyreProfile.js'
import { Language, useCopy } from './PublicLanguage'
import React, { useEffect, useRef, useState } from 'react'
import {
  UserRound,
  ShoppingCart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  ClipboardList,
  Menu,
  X,
  Scale,
  SlidersHorizontal,
  Check,
  Disc3,
  Tractor,
  Car,
  Bike,
  LayoutGrid,
  Tags,
  ListFilter,
} from 'lucide-react'
import { unknown, brands, filterMatches, groupPatterns, byVehicle, finderOptions } from './catalogue'
import { vehicleGroups, branchStoreLink, enquiryTypes } from './vehicleGroups'
import { directory, variantPath, imageText, modelName } from './routes'

export function Logo() {
  return (
    <a className="logo" href="/#home" aria-label="Heavy Machinery Tyre Point home">
      <img src="/hmtp.webp" width="219" height="81" alt="Heavy Machinery Tyre Point" />
    </a>
  )
}
export function Picture({ index, machine = false, alt = '', priority = false }) {
  if (!machine)
    return (
      <img
        className="picture product-picture"
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        src={index}
        alt={alt}
      />
    )
  const extra = index >= 8
  const pos = extra ? index - 8 : index
  const n = extra ? 2 : 3
  return (
    <span
      className={'picture equipment' + (extra ? ' extra' : '')}
      aria-hidden="true"
      style={{
        backgroundPosition: ((pos % n) * 100) / (n - 1) + '% ' + (Math.floor(pos / n) * 100) / (n - 1) + '%',
      }}
    />
  )
}
export function SectionTitle({ children }) {
  return (
    <h2 className="sectitle">
      <i className="slant" />
      {children}
    </h2>
  )
}
export function Select({ label, value, change, options, groups, blank, icon: Icon }) {
  const { word } = useCopy()
  return (
    <label className="select">
      <span>{word(label)}</span>
      <div>
        {Icon && <Icon />}
        <select aria-label={word(label)} value={value || ''} onChange={(e) => change(e.target.value)}>
          <option value="">{word(blank)}</option>
          {groups
            ? groups.map((group) => (
                <optgroup key={group.id} label={word(group.label)}>
                  {group.items.map((type) => (
                    <option value={type} key={type}>
                      {word(type)}
                    </option>
                  ))}
                </optgroup>
              ))
            : options.map((x) => (
                <option key={x} value={x}>
                  {word(x)}
                </option>
              ))}
        </select>
        <ChevronDown className="chev" />
      </div>
    </label>
  )
}
export function Header({ open, shop, compareCount, qty, home }) {
  const { word, lang } = useCopy()
  const [atTop, top] = useState(true)
  const [menu, set] = useState('')
  const ref = useRef()
  useEffect(() => {
    if (menu === 'mobile') ref.current.querySelector('nav button')?.focus()
  }, [menu])
  const [current, active] = useState('home')
  useEffect(() => {
    function outside(e) {
      if (e.key === 'Escape' && ref.current.contains(e.target)) {
        const opener = ref.current.querySelector('button[aria-expanded="true"]')
        set('')
        opener?.focus()
      } else if (!ref.current.contains(e.target)) set('')
    }
    function onScroll() {
      top(scrollY < 52)
      const match = ['home', 'world', 'guide', 'fit', 'finder', 'machinery', 'brands', 'tyres', 'about']
        .filter((id) => document.getElementById(id)?.getBoundingClientRect().top <= 130)
        .at(-1)
      active(!home && match !== 'about' ? 'tyres' : match || 'home')
    }
    onScroll()
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', outside)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', outside)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  const go = (action) => {
    set('')
    action()
  }
  return (
    <header ref={ref} className={home && atTop ? 'at-top' : ''}>
      <div className="wrap head">
        <div onClick={() => set('')}>
          <Logo />
        </div>
        <nav id="catalogue-navigation" className={menu === 'mobile' ? 'expanded' : ''} aria-label="Main">
          <a href="/#home" data-home className={current === 'home' ? 'active' : ''} onClick={() => set('')}>
            {word('Home')}
          </a>
          <div className="drop">
            <button
              aria-expanded={menu === 'tyres'}
              className={current === 'tyres' ? 'active' : ''}
              onClick={() =>
                menu === 'mobile'
                  ? go(() => location.assign(directory))
                  : set(menu === 'tyres' ? '' : 'tyres')
              }
            >
              {word('Tyres')} <ChevronDown />
            </button>
            {menu === 'tyres' && (
              <div className="dropdown">
                <a href={directory} onClick={() => set('')}>
                  {word('All tyres')}
                </a>
                <button onClick={() => go(() => open('request'))}>{word('Request any tyre')}</button>
                <a href="/#finder" onClick={() => set('')}>
                  {word('Tyre finder')}
                </a>
                {['Radial', 'Bias'].map((construction) => (
                  <button key={construction} onClick={() => go(() => shop({ construction }))}>
                    {construction} tyres
                  </button>
                ))}
                <button onClick={() => go(() => open('guide'))}>{word('Tyre guide')}</button>
                <button onClick={() => go(() => open('compare'))}>{word('Compare tyres')}</button>
              </div>
            )}
          </div>
          <a href="/#machinery" className={current === 'machinery' ? 'active' : ''} onClick={() => set('')}>
            {word('Machinery')}
          </a>
          <a href="/#guide" className={current === 'guide' ? 'active' : ''} onClick={() => set('')}>
            {word('3D view')}
          </a>
          <a href="/#brands" className={current === 'brands' ? 'active' : ''} onClick={() => set('')}>
            {word('Brands')}
          </a>
          <a href="/#about" className={current === 'about' ? 'active' : ''} onClick={() => set('')}>
            {word('About')}
          </a>
          <a className="mobile" href="/login/">
            {word('Sign in / My account')}
          </a>
          <button className="mobile" onClick={() => go(() => open('search'))}>
            {word('Search catalogue')}
          </button>
          <a href="/#finder" className="mobile" onClick={() => set('')}>
            {word('Tyre finder')}
          </a>
          <a href="/#world" className="mobile" onClick={() => set('')}>
            Explore tyres
          </a>
          <button className="mobile" onClick={() => go(() => open('request'))}>
            {word('Request any tyre')}
          </button>
          <button className="mobile" onClick={() => go(() => open('guide'))}>
            Tyre Guide
          </button>
          <button className="mobile" onClick={() => go(() => open('compare'))}>
            Compare ({compareCount})
          </button>
        </nav>
        <div className="header-tools">
          <Language lang={lang} />
          <a className="btn primary store-link" href="/store/">
            <ShoppingCart /> {word('Store')}
          </a>
          <a
            className="icon login-link"
            title="Sign in or open your account"
            aria-label="Sign in or open your account"
            href="/login/"
          >
            <UserRound />
          </a>
          <button className="icon" aria-label="Search catalogue" onClick={() => go(() => open('search'))}>
            <Search />
          </button>
          <button
            className="icon hide-small"
            aria-label={'Compare tyres, ' + compareCount + ' selected'}
            title="Compare tyres"
            onClick={() => go(() => open('compare'))}
          >
            <Scale />
            {compareCount > 0 && <b>{compareCount}</b>}
          </button>
          <button
            className="btn outline quote"
            aria-label="Get a Quote"
            onClick={() => go(() => open('quote'))}
          >
            <ClipboardList />
            <span>{word('Get a Quote')}</span>
            {qty > 0 && <b>{qty}</b>}
          </button>
          <button
            className="icon mobile"
            aria-label={word('Menu')}
            aria-controls="catalogue-navigation"
            aria-expanded={menu === 'mobile'}
            onClick={() => set(menu === 'mobile' ? '' : 'mobile')}
          >
            {menu === 'mobile' ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}

function enquiryContext(filters) {
  return {
    mark: filters.size || filters.q,
    type: enquiryTypes.includes(filters.category) ? filters.category : undefined,
  }
}
export function Finder({ shop, open }) {
  const { word } = useCopy()
  const live = useBranchCatalogue()
  const [choice, pick] = useState({})
  const change = (k, v) => pick((x) => (k === 'category' ? byVehicle(x, v, live) : { ...x, [k]: v }))
  const options = finderOptions(choice, live)
  return (
    <div className="wrap finder-container" id="finder">
      <form
        className="finder"
        onSubmit={(e) => {
          e.preventDefault()
          shop(choice)
        }}
      >
        <div className="find-label">
          <i className="slant" />
          <strong>
            Tyre
            <br />
            Finder
          </strong>
        </div>
        <Select
          label="Vehicle type"
          blank="All vehicles"
          icon={Tractor}
          value={choice.category}
          change={(v) => change('category', v)}
          groups={vehicleGroups}
        />
        <Select
          label="Tyre Size"
          blank="All sizes"
          icon={Disc3}
          value={choice.size}
          change={(v) => change('size', v)}
          options={options.sizes}
        />
        <Select
          label="Brand"
          blank="All brands"
          icon={Tags}
          value={choice.brand}
          change={(v) => change('brand', v)}
          options={options.brands}
        />
        <Select
          label="Tread pattern"
          blank="All patterns"
          options={treads}
          value={choice.tread}
          change={(v) => change('tread', v)}
        />
        <Select
          label="Season"
          blank="All seasons"
          options={seasons}
          value={choice.season}
          change={(v) => change('season', v)}
        />
        <button className="btn primary" type="submit">
          <Search />
          {word('Find Tyres')}
        </button>
      </form>
      <p className="more-sizes">
        {word('Can’t find your size?')}{' '}
        <button onClick={() => open('request', enquiryContext(choice))}>{word('Request any tyre')}</button>
      </p>
    </div>
  )
}
function TukTuk() {
  return (
    <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 16v-4l3-2 2-6h12l2 2v10h-1M8 16h7M5 10h5V4M10 10v4h5V7h6M3 12h2" />
      <circle cx="5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
    </svg>
  )
}
const vehicleIcons = { heavy: Tractor, light: Car, two: Bike, three: TukTuk, other: LayoutGrid }

function VehicleImage({ row, column }) {
  // The 1536 × 1024 sheet has small variations in its gutters. Use a 304 × 256 window.
  const x = [10, 320, 619, 922, 1232][column]
  const y = [6, 264, 534, 792][row]
  return (
    <span
      className="picture vehicle-picture"
      aria-hidden="true"
      style={{ backgroundPosition: (x / (1536 - 304)) * 100 + '% ' + (y / (1024 - 256)) * 100 + '%' }}
    />
  )
}

export function Machinery({ shop }) {
  const { word } = useCopy()
  const [active, choose] = useState(0)
  const tabs = useRef(null)
  const rail = useRef(null)
  const [ends, set] = useState([true, false])
  useEffect(() => {
    const el = rail.current
    const check = () => {
      const left = el.scrollLeft < 2
      const right = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2
      set((old) => (old[0] === left && old[1] === right ? old : [left, right]))
    }
    check()
    const resize = new ResizeObserver(check)
    resize.observe(el)
    el.addEventListener('scroll', check)
    return () => {
      resize.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [active])
  function scroll(n) {
    const el = rail.current
    if (el.children.length < 2) return
    el.scrollBy({
      left:
        n *
        (el.children[1].offsetLeft - el.children[0].offsetLeft) *
        Math.max(1, Math.floor(el.clientWidth / el.children[0].clientWidth / 2)),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  function navigate(event) {
    const length = vehicleGroups.length
    const index = {
      ArrowLeft: (active + length - 1) % length,
      ArrowRight: (active + 1) % length,
      Home: 0,
      End: length - 1,
    }[event.key]
    if (index === undefined) return
    event.preventDefault()
    choose(index)
    tabs.current.children[index].focus({ preventScroll: true })
  }
  return (
    <section className="wrap machine-section" id="machinery">
      <div className="heading">
        <SectionTitle>{word('Shop by Machinery')}</SectionTitle>
        {!(ends[0] && ends[1]) && (
          <div className="stepper">
            <button aria-label={word('Previous vehicles')} disabled={ends[0]} onClick={() => scroll(-1)}>
              <ChevronLeft />
            </button>
            <button disabled={ends[1]} aria-label={word('More vehicles')} onClick={() => scroll(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div
        className="vehicle-tabs"
        ref={tabs}
        role="tablist"
        aria-label={word('Vehicle type')}
        onKeyDown={navigate}
      >
        {vehicleGroups.map(({ id, label, short }, i) => {
          const Icon = vehicleIcons[id]
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={'vehicle-tab-' + id}
              aria-label={word(label)}
              aria-controls={'vehicle-panel-' + id}
              aria-selected={active === i}
              tabIndex={active === i ? 0 : -1}
              onClick={() => choose(i)}
            >
              <span aria-hidden="true">
                <Icon />
              </span>
              <span className="vehicle-wide">{word(label)}</span>
              <span className="vehicle-short">{word(short)}</span>
            </button>
          )
        })}
      </div>
      {vehicleGroups.map(({ id, items }, row) => (
        <div
          role="tabpanel"
          key={id}
          id={'vehicle-panel-' + id}
          aria-labelledby={'vehicle-tab-' + id}
          hidden={active !== row}
        >
          {active === row && (
            <div className="rail" ref={rail}>
              {items.map((category, i) => (
                <button key={category} type="button" onClick={() => shop({ category })}>
                  <div>
                    {row === 0 ? <Picture machine index={i} /> : <VehicleImage row={row - 1} column={i} />}
                  </div>
                  {word(category)}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
export function Brands({ shop }) {
  return (
    <section className="brands" id="brands" aria-label="Browse by brand">
      <div className="wrap">
        {brands.map((brand, i) => (
          <button key={brand} className="brand" onClick={() => shop({ brand })}>
            <img src={'/brands/' + [5, 9, 10, 4, 12][i] + '.jpg'} loading="lazy" alt={brand} />
          </button>
        ))}
      </div>
    </section>
  )
}

function ReferenceNote({ category, open, filters }) {
  const { word } = useCopy()
  const [store, setStore] = useState('')
  useEffect(() => {
    function update() {
      try {
        setStore(category ? branchStoreLink(category, storedWorkspace(), tab.read('hmtp:branch')) : '')
      } catch {
        setStore('')
      }
    }
    update()
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [category])
  return (
    <div className="reference-note">
      <span>{word('Confirm fitment and availability with HMTP before ordering.')}</span>
      {store && (
        <a className="link" href={store}>
          {word('Shop tyres')}
        </a>
      )}
      {category && (
        <button className="link" onClick={() => open('request', enquiryContext(filters))}>
          {word('Ask about tyres')}
        </button>
      )}
    </div>
  )
}

export function Catalogue({ full = false, open, filters, setFilters, shop, showProduct, toggle, compare }) {
  const { word } = useCopy()
  const [expanded, more] = useState(false)
  const [showFilters, show] = useState(false)
  const [order, sort] = useState('Featured')
  const live = useBranchCatalogue()
  const matches = filterMatches(filters, live)
  const unfiltered = filterMatches({ ...filters, tread: '', season: '' }, live)
  const options = finderOptions(filters, live)
  const rows = groupPatterns(matches)
  const facet = (key) =>
    [
      ...new Set(
        filterMatches({ ...filters, [key]: '' }, live)
          .map((t) => t[key])
          .filter((v) => v && v !== unknown),
      ),
    ].sort()
  const hasReferences = matches.some((t) => t.reference)
  const currentCodes = showFilters ? facet('code') : []
  const listed = matches.filter((t) => t.size !== unknown).length
  const update = (k, v) => {
    setFilters(k === 'category' ? byVehicle(filters, v, live) : { ...filters, [k]: v })
    more(false)
  }
  const active = Object.entries(filters).filter(([, val]) => val)
  if (order === 'Featured' && !active.length) {
    // Show one of each new group beside the first four HMTP models.
    const preview = vehicleGroups
      .slice(1)
      .map((group) => rows.find(([p]) => p.category === group.items[0]))
      .filter(Boolean)
    for (const item of preview) rows.splice(rows.indexOf(item), 1)
    rows.splice(4, 0, ...preview)
  }
  if (order !== 'Featured')
    rows.sort(([a], [b]) =>
      order === 'Brand A–Z'
        ? a.brand.localeCompare(b.brand)
        : (parseFloat(a.rim) || Infinity) - (parseFloat(b.rim) || Infinity),
    )
  const [selections, choose] = useState({})
  return (
    <section className="catalogue wrap" id="tyres">
      <div className="heading">
        {full ? (
          <h1 className="sectitle">
            <i className="slant" />
            {word('Tyre Catalogue')}
          </h1>
        ) : (
          <SectionTitle>{word('Tyre Catalogue')}</SectionTitle>
        )}
        <div className="actions">
          <button
            className={'btn small ' + (showFilters ? 'ink' : 'border')}
            aria-expanded={showFilters}
            onClick={() => show(!showFilters)}
          >
            <SlidersHorizontal />
            {word('Filters')}
          </button>
          <div className="sort">
            <ListFilter />
            <select aria-label="Sort by" value={order} onChange={(e) => sort(e.target.value)}>
              <option>Featured</option>
              <option>Brand A–Z</option>
              <option>Rim size</option>
            </select>
            <ChevronDown />
          </div>
        </div>
      </div>
      <TreadPicker
        filters={filters}
        rows={unfiltered}
        set={(v) => {
          setFilters(v)
          more(false)
        }}
        word={word}
      />
      {showFilters && (
        <div className="filter-grid">
          <Select
            label="Vehicle type"
            blank="All vehicles"
            groups={vehicleGroups}
            value={filters.category}
            change={(v) => update('category', v)}
          />
          <Select
            label="Size"
            blank="All sizes"
            options={options.sizes}
            value={filters.size}
            change={(v) => update('size', v)}
          />
          <Select
            label="Brand"
            blank="All brands"
            options={options.brands}
            value={filters.brand}
            change={(v) => update('brand', v)}
          />
          <Select
            label="Tyre category"
            blank="All"
            options={facet('groupLabel')}
            value={filters.groupLabel}
            change={(v) => update('groupLabel', v)}
          />
          <Select
            label="Construction"
            blank="All types"
            options={facet('construction')}
            value={filters.construction}
            change={(v) => update('construction', v)}
          />
          {(currentCodes.length > 0 || filters.code) && (
            <Select
              label="Tread code"
              blank="All codes"
              options={currentCodes}
              value={filters.code}
              change={(v) => update('code', v)}
            />
          )}
        </div>
      )}
      {full && (
        <p className="range-intro">
          Filter by vehicle, size or brand. Select a tyre to compare specifications or request a quote.
        </p>
      )}
      <div className="results">
        <span role="status">
          {rows.length} {rows.length === 1 ? 'model' : 'models'} · {listed}{' '}
          {listed === 1 ? 'listed variant' : 'listed variants'}
        </span>
        {!full && !active.length && (
          <a className="link all-link" href={directory}>
            Full catalogue
          </a>
        )}
        {active.map(([k, val]) => (
          <button key={k} className="chip" onClick={() => update(k, '')}>
            {word(val)} <X />
          </button>
        ))}
        {!!active.length && (
          <button className="link" onClick={() => shop({})}>
            Clear all
          </button>
        )}
      </div>
      {hasReferences && <ReferenceNote category={filters.category} filters={filters} open={open} />}
      {rows.length === 0 ? (
        <div className="empty">
          <Search />
          <h3>No matching tyres</h3>
          <p>Ask HMTP about this size or try a different search.</p>
          <button className="btn ink" onClick={() => open('request', enquiryContext(filters))}>
            Request this tyre
          </button>
          <button className="btn primary" onClick={() => shop({})}>
            Show all tyres
          </button>
        </div>
      ) : (
        <div className="cards">
          {rows.slice(0, expanded || full ? rows.length : 8).map((group) => {
            const p = group.find((t) => selections[modelName(t)] === t.id) || group[0]
            const picked = compare.includes(p.id)
            const positions = [...new Set(group.map((t) => t.details['Wheel position']))]
            const spec =
              p.code || p.details.ETRTO || (p.reference && p.construction === unknown ? '' : p.construction)
            return (
              <article className={'product' + (p.reference ? ' reference-product' : '')} key={modelName(p)}>
                <button
                  className="cardphoto"
                  onClick={() => showProduct(p.id)}
                  aria-label={'View ' + p.brand + ' ' + p.name}
                >
                  <Picture index={p.picture} alt={imageText(p)} />
                </button>
                <button
                  className={'compare-icon ' + (picked ? 'chosen' : '')}
                  aria-label={(picked ? 'Remove from comparison ' : 'Compare ') + p.name}
                  aria-pressed={picked}
                  title={picked ? 'Remove from comparison' : 'Compare'}
                  onClick={() => toggle(p.id)}
                >
                  {picked ? <Check /> : <Scale />}
                </button>
                <div className="cardinfo">
                  <div className="meta">
                    {p.brand}
                    <span>{word(p.category)}</span>
                  </div>
                  <h3>
                    <a href={variantPath(p)}>{p.name}</a>
                  </h3>
                  <TyreBits p={p} word={word} />
                  {p.reference && <div className="reference-caption">{word('By enquiry')}</div>}
                  <div className="size-row">
                    {group.length === 1 ? (
                      <strong>{p.reference ? p.size : p.option}</strong>
                    ) : (
                      <div className="sort">
                        <select
                          value={p.id}
                          aria-label={'Size for ' + p.name}
                          onChange={(e) => choose({ ...selections, [modelName(p)]: e.target.value })}
                        >
                          {positions.map((position) => {
                            const options = group
                              .filter((t) => t.details['Wheel position'] === position)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {position ? t.size : t.option}
                                </option>
                              ))
                            return position ? (
                              <optgroup key={position} label={word(position)}>
                                {options}
                              </optgroup>
                            ) : (
                              options
                            )
                          })}
                        </select>
                        <ChevronDown />
                      </div>
                    )}
                    <span>
                      {[p.details['Wheel position'] && word(p.details['Wheel position']), spec]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <a
                    className="btn border"
                    href={variantPath(p)}
                    aria-label={'View details for ' + modelName(p)}
                  >
                    {word('View Details')}
                  </a>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {!full && rows.length > 8 && (
        <button
          className="btn ink more"
          onClick={() => {
            if (expanded) document.getElementById('tyres').scrollIntoView()
            more(!expanded)
          }}
        >
          {expanded ? 'Show fewer tyres' : 'View all ' + rows.length + ' models'}
          <ChevronDown style={{ rotate: expanded ? '180deg' : '0deg' }} />
        </button>
      )}
    </section>
  )
}
