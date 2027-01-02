import { withWorkspaceLock } from '../services/storage/workspace'
import { useLocalList } from './localList'
import { device, tab } from '../services/storage/browser.js'
import { Showcase } from './care/Showcase'
import { FinderTools } from './care/Find'
import { belongs, groupsOf, groupPath, seasons, treads } from '../tyreProfile.js'
import { TreadPicker, TyreBits, TyreSpecs } from '../TreadPicker'
import { eventHit, Preferences, Pickup, BranchAvailability } from './review/Shop'
import { CustomerOptions } from './advanced/Engagement'
import { Lookup } from './advanced/Trade'
import { Act as TradeAct } from './advanced/Board'
import { t } from './suite/locale.js'
import { CRM, Backorder } from './suite/CRM'
import { reminders } from './suite/crm'
import { Statements } from './Statements.jsx'
import { PriceButton, Ask, Requests } from './Negotiation'
import { paymentChoices, terms, addDays } from './orders.js'
import { wallet, redeemLimit, projected } from './rewards.js'
import { MemberCard } from './MemberCard'
import { Tracking } from './Tracking'
import { Garage } from './suite/Garage'
import React, { useState, useEffect, useRef } from 'react'
import {
  ZoomIn,
  ZoomOut,
  ShoppingCart,
  UserRound,
  Heart,
  SlidersHorizontal,
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
  LogOut,
  Store as Shop,
  Truck,
} from 'lucide-react'
import { areas, dateKey, label, stock, sellable, sum, total, money, item, staff } from './domain'
import {
  BranchSelector,
  useApp,
  Logo,
  useHash,
  Field,
  Photo,
  Badge,
  SearchBox,
  Empty,
  signOut,
} from './context'
import { effectiveTaxes, bill } from './billing.js'
import { Charges, ContactForm, showDoc } from './Documents'
import { groupPatterns, filterMatches, product, sizes, unknown } from '../catalogue'
import { variantPath } from '../routes'
import { Season } from '../seasons/Season'
import './store.css'

const shopLink = '/store/'
const basketKey = (id) =>
  'hmtp:basket:' +
  id +
  'hmtp:cart' +
  (tab.read('hmtp:branch') && tab.read('hmtp:branch') !== 'HQ' ? ':' + tab.read('hmtp:branch') : '')
function Quantity({ value, max, update }) {
  return (
    <div className="qty">
      <button
        type="button"
        aria-label={t('Decrease quantity')}
        disabled={value <= 1}
        onClick={() => update(value - 1)}
      >
        <Minus />
      </button>
      <b>{value}</b>
      <button
        type="button"
        aria-label={t('Increase quantity')}
        disabled={value >= max}
        onClick={() => update(value + 1)}
      >
        <Plus />
      </button>
    </div>
  )
}
function TyrePhoto({ p }) {
  const [zoom, toggle] = useState(false)
  const [focus, move] = useState([50, 50])
  function point(e) {
    const box = e.currentTarget.getBoundingClientRect()
    const pct = (v, n) => Math.max(0, Math.min(100, (v * 100) / n))
    move([pct(e.clientX - box.left, box.width), pct(e.clientY - box.top, box.height)])
  }
  const Icon = zoom ? ZoomOut : ZoomIn
  const label = t(zoom ? 'Zoom out' : 'Zoom tyre photo')
  return (
    <button
      type="button"
      className="product-image tyre-zoom"
      aria-pressed={zoom}
      aria-label={label}
      onClick={(e) => {
        if (!zoom && e.detail > 0 && e.target.tagName === 'IMG') point(e)
        else move([50, 50])
        toggle(!zoom)
      }}
      onPointerMove={(e) => {
        if (zoom && e.pointerType === 'mouse') point(e)
      }}
      onKeyDown={(e) => {
        if (!zoom) return
        const dir = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]
        if (dir) {
          e.preventDefault()
          move(focus.map((v, i) => Math.max(0, Math.min(100, v + dir[i]))))
        }
      }}
    >
      <img
        src={p.picture}
        alt={p.name}
        draggable="false"
        style={{ transformOrigin: focus.map((n) => n + '%').join(' ') }}
      />
      <span>
        <Icon size={16} />
        {label}
      </span>
    </button>
  )
}
function Details({ selected, add }) {
  const [id, set] = useState(selected)
  const { db } = useApp()
  const p = item(db, id)
  const [qty, update] = useState(1)
  if (!p?.active) return <Empty>{t('This tyre has been withdrawn from sale.')}</Empty>
  const group = db.products.filter((x) => x.active && x.name === p.name && x.brand === p.brand)
  return (
    <div className="two product-view">
      <TyrePhoto p={p} key={p.id} />
      <div className="stack">
        <small>
          {p.category} · {p.id}
        </small>
        <h2>
          {p.brand} {p.name}
        </h2>
        <small>{groupPath(db, p)}</small>
        <Field
          title={t('Size and ply')}
          options={group.map((x) => [x.id, x.option || x.size])}
          value={p.id}
          onChange={(e) => {
            set(e.target.value)
            update(1)
          }}
        />
        {p.ageOffer && p.ageOffer.price === p.price && (
          <div className="care-offer">
            <del>{money(p.ageOffer.list)}</del> · Stock offer through {p.ageOffer.end}. Ask HMTP for the exact
            manufacture week.
          </div>
        )}
        <Showcase p={p} key={p.id} />
        <TyreSpecs p={p} word={t} />
        {sellable(p) ? (
          <>
            <div className="between">
              <h2>{money(p.price)}</h2>
              <Badge>{stock(p) ? t('In stock') : t('Out of stock')}</Badge>
            </div>
            <small>
              {p.construction} · {stock(p)} available · Demo price
            </small>
            <BranchAvailability p={p} qty={qty} />
            {!stock(p) && <Backorder p={p} title={t('Backorder')} />}
            {stock(p) > 0 && (
              <>
                <Quantity value={qty} max={Math.min(stock(p), 999)} update={update} />
                <button disabled={qty > stock(p)} className="btn gold" onClick={() => add(p, qty)}>
                  <ShoppingCart /> {t('Add to cart')}
                </button>
                <PriceButton p={p} qty={qty} />
              </>
            )}
          </>
        ) : (
          <p>Contact HMTP to confirm this size and price.</p>
        )}
        {product(p.id) && !product(p.id).construction.includes(unknown) && (
          <a className="link" href={variantPath(p)}>
            Specifications & quote
          </a>
        )}
      </div>
    </div>
  )
}
function Card({ group, add, wishes, toggle, view }) {
  const [id, set] = useState('')
  const p = group.find((t) => t.id === id) || group.find((t) => sellable(t) && stock(t)) || group[0]
  const favourite = wishes.includes(p.id)
  return (
    <article className="product">
      <div className="product-image">
        <button className="image-open" aria-label={t('View') + ' ' + p.name} onClick={() => view(p)}>
          <img src={p.picture} loading="lazy" alt={p.name} />
        </button>
        <button
          className="icon save"
          aria-label={t('Save') + ' ' + p.name}
          aria-pressed={favourite}
          onClick={() => toggle(p.id)}
        >
          <Heart fill={favourite ? 'currentColor' : 'none'} />
        </button>
        {sellable(p) && stock(p) <= p.min && (
          <span className="tag">{stock(p) ? stock(p) + ' left' : t('Sold out')}</span>
        )}
      </div>
      <div className="product-text">
        <small>
          {p.brand} · {p.category}
        </small>
        <h3>
          <button onClick={() => view(p)}>{p.name}</button>
        </h3>
        <TyreBits p={p} word={t} />
        <select aria-label={t('Size of') + ' ' + p.name} value={p.id} onChange={(e) => set(e.target.value)}>
          {group.map((x) => (
            <option key={x.id} value={x.id}>
              {x.size}
              {x.rating !== unknown ? ' · ' + x.rating : ''}
            </option>
          ))}
        </select>
        <div className="between buy-row">
          {sellable(p) ? (
            <>
              <b>
                {p.ageOffer && p.ageOffer.price === p.price && (
                  <small className="care-offer">
                    <del>{money(p.ageOffer.list)}</del>{' '}
                  </small>
                )}
                {money(p.price)}
              </b>
              {!stock(p) ? (
                <Backorder p={p} title={t('Backorder')} />
              ) : (
                <button
                  className="btn dark"
                  aria-label={t('Add {name} to cart').replace('{name}', p.name)}
                  disabled={!stock(p)}
                  onClick={() => add(p, 1)}
                >
                  <ShoppingCart /> {t('Add')}
                </button>
              )}
            </>
          ) : (
            <a className="link" href={variantPath(p)}>
              Ask about availability
            </a>
          )}
        </div>
        <PriceButton p={p} />
      </div>
    </article>
  )
}
function Browse({ add, wishes, toggle, saved }) {
  const { db, show, notify } = useApp()
  const [filters, set] = useState(() => {
      if (saved) return {}
      const params = new URLSearchParams(location.search)
      const category = params.get('category'),
        season = params.get('season'),
        tread = params.get('tread')
      const selection = {}
      if (category && db.products.some((p) => p.active && p.category === category))
        selection.category = category
      if (seasons.includes(season)) selection.season = season
      if (treads.includes(tread)) selection.tread = tread
      return selection
    }),
    [sort, order] = useState('Featured'),
    [expanded, expand] = useState(false)
  const filterButton = useRef(null)
  const filterHeading = useRef(null)
  useEffect(() => {
    if (expanded) filterHeading.current?.focus()
  }, [expanded])
  function closeFilters() {
    expand(false)
    filterButton.current?.focus()
  }
  const active = db.products.filter((p) => p.active).map((p) => ({ ...p, groupLabel: groupPath(db, p) }))
  const update = (k, v) => set({ ...filters, [k]: v })
  function view(p) {
    eventHit('Product')
    show(t('Tyre details'), <Details selected={p.id} add={add} />, true)
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (['category', 'season', 'tread'].some((key) => params.has(key)))
      history.replaceState(null, '', shopLink + location.hash)
    const request = params.get('request')
    const id = request || params.get('sku')
    if (id) {
      const p = active.find((t) => t.id === id)
      if (p) eventHit('Product')
      if (p && request) show('Request a better price', <Ask id={id} />)
      else if (p) view(p)
      else notify('This tyre is not currently listed in the demo store.', true)
      history.replaceState(null, '', shopLink)
    }
  }, [])
  const { available, max, tyreGroup, tread, season, assisted, ...rest } = filters
  const eligible = filterMatches(rest, active)
    .filter((p) => !assisted || assisted.ids.includes(p.id))
    .filter((p) => belongs(db, p, tyreGroup))
    .filter(
      (p) =>
        (!available || (sellable(p) && stock(p))) &&
        (!max || (sellable(p) && p.price <= Number(max))) &&
        (!saved || wishes.includes(p.id)),
    )
  const rows = filterMatches({ tread, season }, eligible)
  const tree = groupsOf(db)
    .filter((c) => active.some((p) => belongs(db, p, c.id)))
    .map((c) => [c.id, groupPath(db, { tyreGroup: c.id })])
    .sort((a, b) => a[1].localeCompare(b[1]))
  if (sort !== 'Featured') rows.sort((a, b) => (a.price - b.price) * (sort === 'Price high to low' ? -1 : 1))
  const groups = groupPatterns(rows)
  const options = (k) => [...new Set(active.map((p) => p[k]).filter(Boolean))].sort()
  return (
    <>
      <div className="store-hero">
        <Season placement="shop" />
        <div className="shop-width">
          <div className="over">Heavy Machinery Tyre Point</div>
          <h1>
            {saved ? t('Saved') : t('Tyre')} <em>{saved ? t('tyres.') : t('store.')}</em>
          </h1>
          <p>{t('Find your size and choose pickup or delivery.')}</p>
        </div>
      </div>
      <div className="shop-width">
        <div className="demo-strip">
          {t('Demo store · Sample prices and stock in LKR. No real orders or payments.')}
        </div>
        <TreadPicker word={t} filters={filters} rows={eligible} set={set} shop />
        <FinderTools set={set} selection={assisted} />
        <Lookup />
        <div className="store-body">
          <aside
            id="store-filters"
            aria-labelledby="filter-title"
            className={expanded ? 'filters opened' : 'filters'}
            onKeyDown={(event) => {
              if (expanded && event.key === 'Escape') closeFilters()
            }}
          >
            <div className="between">
              <h2 ref={filterHeading} id="filter-title" tabIndex={-1}>
                {t('Filters')}
              </h2>
              <button className="link" onClick={() => set({})}>
                {t('Clear all')}
              </button>
            </div>
            <Field
              title={t('Tyre category')}
              options={[['', t('All')], ...tree]}
              value={tyreGroup || ''}
              onChange={(e) => update('tyreGroup', e.target.value)}
            />
            {[
              ['category', 'Vehicle type'],
              ['brand', 'Brand'],
              ['size', 'Tyre size'],
              ['construction', 'Construction'],
              ['terrain', 'Surface'],
              ['layout', 'Tread layout'],
              ['position', 'Wheel position'],
              ['tube', 'Tube type'],
            ]
              .filter(([k]) => options(k).length)
              .map(([k, title]) => (
                <Field
                  key={k}
                  title={t(title)}
                  value={filters[k] || ''}
                  options={[['', t('All')], ...(k === 'size' ? sizes(active) : options(k))]}
                  onChange={(e) => update(k, e.target.value)}
                />
              ))}
            <Field
              title={t('Maximum price (LKR)')}
              placeholder={t('Any price')}
              type="number"
              min="0"
              value={max || ''}
              onChange={(e) => update('max', e.target.value)}
            />
            <label className="row">
              <input
                type="checkbox"
                checked={!!available}
                onChange={(e) => update('available', e.target.checked)}
              />{' '}
              {t('In stock only')}
            </label>
            <button className="btn gold filter-button" onClick={closeFilters}>
              {t('Show {count} models').replace('{count}', groups.length)}
            </button>
            <div className="service">
              <b>{t("Can't find your size?")}</b>
              <a className="link" href="/#finder">
                {t('Try the tyre finder')}
              </a>
            </div>
          </aside>
          <main>
            <div className="row store-tools wrap">
              <SearchBox
                value={filters.q || ''}
                onChange={(v) => update('q', v)}
                placeholder={t('Search by model, brand or size')}
              />
              <button
                className="btn filter-button"
                ref={filterButton}
                aria-controls="store-filters"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <SlidersHorizontal /> {t('Filters')}
              </button>
              <select aria-label={t('Sort tyres')} value={sort} onChange={(e) => order(e.target.value)}>
                {['Featured', 'Price low to high', 'Price high to low'].map((s) => (
                  <option key={s} value={s}>
                    {t(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="between count" role="status" aria-atomic="true">
              <strong>
                {groups.length} {t('Models')}
              </strong>
              <small>
                {rows.filter((p) => sellable(p) && stock(p)).length} {t('Available')}
              </small>
            </div>
            <div className="cards">
              {groups.map((group) => (
                <Card key={group[0].brand + ':' + group[0].name} {...{ group, wishes, toggle, view, add }} />
              ))}
            </div>
            {!groups.length && (
              <Empty>
                {saved && !wishes.length
                  ? t('Tap the heart on a tyre to save it.')
                  : t('No tyres match these filters.')}
                <button
                  className="btn"
                  onClick={() => {
                    set({})
                    location.hash = 'shop'
                  }}
                >
                  {t('Browse all tyres')}
                </button>
              </Empty>
            )}
          </main>
        </div>
      </div>
    </>
  )
}
function Cart({ cart: standard, setCart, cartCurrent, consumeCart, checkout, dealId, bulkId, quoteId }) {
  const { db, user, run } = useApp()
  const [area, zone] = useState(''),
    [lift, unload] = useState('No')
  const [delivery, change] = useState('Pickup')
  const customer = db.customers.find((c) => c.id === user?.id)
  const deal =
    dealId &&
    db.deals.find(
      (x) => x.id === dealId && x.party === user?.id && x.status === 'Accepted' && x.expiry >= dateKey(),
    )
  const bulk =
    bulkId &&
    db.ops.find(
      (r) => r.kind === 'bulk' && r.party === user?.id && r.id === bulkId && r.status === 'Approved',
    )
  const quote =
    quoteId &&
    db.docs.find(
      (x) =>
        x.id === quoteId &&
        x.party === user?.id &&
        x.signoff &&
        x.type === 'Quote' &&
        x.status === 'Open' &&
        x.expiry >= dateKey(),
    )
  const capacity = (p) =>
    p
      ? stock(p) + (quote?.reservedUntil >= dateKey() ? quote.lines.find((l) => l.id === p.id)?.qty || 0 : 0)
      : 0
  const cart = quote ? quote.lines : bulk ? bulk.lines : deal ? [{ id: deal.sku, qty: deal.qty }] : standard
  const lines = quote
    ? quote.lines
    : bulk
      ? bulk.lines
      : deal
        ? [{ ...cart[0], price: Math.min(item(db, deal.sku)?.price ?? deal.price, deal.price) }]
        : cart.map((l) => ({ ...l, price: item(db, l.id)?.price || 0 }))
  const invalid = cart.some((l) => {
    const p = item(db, l.id)
    return !sellable(p) || capacity(p) < l.qty
  })
  const choices = paymentChoices(delivery, db.tenders)
  const [selection, choose] = useState(choices[0][0])
  const method = choices.some(([k]) => k === selection) ? selection : choices[0][0]
  const credit = terms(db, user?.id, dateKey())
  const member = wallet(db, user?.id)
  const [redeem, usePoints] = useState('')
  const limit = redeemLimit(db, member, total(lines))
  const validPoints = !Number(redeem) || (Number(redeem) >= db.rewardPlan.minimum && Number(redeem) <= limit)
  const invoice = quote
    ? quote.bill
    : bill(lines, effectiveTaxes(db, dateKey()), false, validPoints ? Number(redeem) : 0)
  const plan = freight(db, area, lines, lift === 'Yes')
  const fee = delivery === 'Pickup' || member.free ? 0 : plan.fee
  function submit(e) {
    e.preventDefault()
    if (!checkout) {
      location.assign(!user ? '/login/?next=checkout' : '/store/#checkout')
      return
    }
    const data = Object.fromEntries(new FormData(e.currentTarget))
    run(
      {
        type: 'checkout',
        quote: quoteId,
        deal: dealId,
        bulk: bulkId,
        redeem: Number(redeem),
        expectedTotal: invoice.grand + fee,
        lines,
        delivery,
        ...data,
        method,
      },
      null,
      (id) => {
        eventHit('Order')
        location.assign('/account/#order-' + id)
      },
      () => {
        location.assign('/account/#review')
      },
      cartCurrent,
      consumeCart,
    )
  }
  if ((quoteId !== undefined && !quote) || (dealId !== undefined && !deal) || (bulkId !== undefined && !bulk))
    return (
      <Empty>
        {t('Agreement unavailable or expired.')}{' '}
        <a href="/account/" className="btn">
          {t('My requests')}
        </a>
      </Empty>
    )
  if (!lines.length)
    return (
      <Empty>
        <h1>{t('Your cart is empty')}</h1>
        <a className="btn gold" href={shopLink}>
          {t('Shop tyres')}
        </a>
      </Empty>
    )
  if (checkout && (!user || staff(user)))
    return (
      <Empty>
        {t('Use a customer account for checkout.')}
        <button
          className="btn gold"
          onClick={() => {
            tab.remove('hmtp:session')
            location.assign('/login/?next=checkout')
          }}
        >
          {t('Customer sign-in')}
        </button>
      </Empty>
    )
  return (
    <main className="shop-width section">
      <div className="between wrap">
        <h1>{checkout ? t('Checkout') : t('Your cart')}</h1>
        {quote && (
          <p>
            {quote.id} · V{quote.version || 1} · {t('Valid until')} {quote.expiry}
          </p>
        )}
        {deal ? (
          <a className="link" href="/account/">
            {t('My price requests')}
          </a>
        ) : (
          <a className="link" href={checkout ? '#cart' : shopLink}>
            {checkout ? t('Edit cart') : t('Continue shopping')}
          </a>
        )}
      </div>
      {deal && (
        <div className="hint">
          Agreement {deal.id} · {money(lines[0].price)} each · Valid through {deal.expiry}. Your regular cart
          stays separate.
        </div>
      )}
      <form className="checkout" onSubmit={submit}>
        <div className="stack">
          {checkout && (
            <div className="stack panel">
              <h2>{t('Contact & delivery')}</h2>
              <p className="hint">{t('Demo checkout. Please use sample details only.')}</p>
              <div className="two">
                <Field
                  title={t('Full name')}
                  name="name"
                  defaultValue={customer?.name || user.name}
                  required
                />
                <Field
                  title={t('Phone number')}
                  name="phone"
                  type="tel"
                  defaultValue={customer?.phone}
                  placeholder="077 000 0000"
                  required
                />
              </div>
              <Field title={t('Email')} name="email" type="email" defaultValue={customer?.email} />
              <div className="two">
                {['Pickup', 'Delivery'].map((v) => (
                  <button
                    type="button"
                    key={v}
                    className={'btn ' + (delivery === v ? 'dark' : '')}
                    aria-pressed={delivery === v}
                    onClick={() => {
                      if (delivery === v) return
                      change(v)
                      choose(paymentChoices(v, db.tenders)[0][0])
                    }}
                  >
                    {v === 'Pickup' ? <Shop /> : <Truck />}
                    {t(v)}
                  </button>
                ))}
              </div>
              {delivery === 'Delivery' ? (
                <>
                  <Field
                    title={t('Delivery area')}
                    name="area"
                    value={area}
                    onChange={(e) => zone(e.target.value)}
                    required
                    options={[
                      ['', t('Select your area')],
                      ...areas(db),
                      ['Other', t('Other · arrange with the store')],
                    ]}
                  />
                  {plan.zone && (
                    <>
                      <Field
                        title={t('Unloading assistance')}
                        name="lift"
                        value={lift}
                        onChange={(e) => unload(e.target.value)}
                        options={['No', 'Yes'].map((value) => [value, t(value)])}
                      />
                      <Field
                        title={t('Preferred delivery window')}
                        placeholder={t('e.g. 09:00–12:00')}
                        name="window"
                        required
                      />
                      <p className="hint">
                        {plan.load} {t('units')} · {plan.capacity} {t('per run')} · {plan.runs} {t('run(s)')}{' '}
                        · {money(fee)}
                      </p>
                    </>
                  )}
                  <Field
                    title={t('Delivery address')}
                    name="address"
                    required
                    defaultValue={customer?.address}
                  />
                </>
              ) : (
                <>
                  <small>
                    {t('Collect at')} {db.settings.address}
                  </small>
                  <Pickup />
                </>
              )}
              <Field
                title={t('Payment')}
                options={choices.map(([k, v]) => [k, t(v)])}
                value={method}
                onChange={(e) => choose(e.target.value)}
              />
              {method === 'Credit' && (
                <div className="hint">
                  {credit.enabled
                    ? t('Available {amount} · Due {date}')
                        .replace('{amount}', money(credit.available))
                        .replace('{date}', addDays(dateKey(), credit.days))
                    : t('Ask the accounts desk to enable credit.')}
                  {credit.available < invoice.grand + fee && (
                    <small className="error">
                      {t('Credit unavailable for this total. Choose another payment method.')}
                    </small>
                  )}
                </div>
              )}
              {method === 'Transfer pending' && (
                <>
                  <Field title={t('Demo transfer reference')} name="bankReference" required maxLength="50" />
                  <small>{t('Use sample data. Accounts must verify payment before handover.')}</small>
                </>
              )}
              {method === 'Card demo' && (
                <small>{t('The demo will mark the order as paid. No card details are collected.')}</small>
              )}
            </div>
          )}
          {lines.map((l) => {
            const p = item(db, l.id)
            if (!p)
              return (
                <div className="panel" key={l.id}>
                  {t('This tyre is unavailable.')}{' '}
                  {cartCurrent && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setCart(cart.filter((x) => x.id !== l.id))}
                    >
                      {t('Remove unavailable tyre')}
                    </button>
                  )}
                </div>
              )
            return (
              <div className="panel cart-item" key={l.id}>
                <div>
                  <Photo p={p} />
                  <small>
                    {money(l.price)} {t('each')}
                  </small>
                </div>
                <div className="row">
                  {checkout ? (
                    <b>× {l.qty}</b>
                  ) : (
                    <Quantity
                      value={l.qty}
                      max={Math.min(stock(p), 999)}
                      update={(qty) => setCart(cart.map((x) => (x.id === l.id ? { ...x, qty } : x)))}
                    />
                  )}
                  <strong>{money(l.price * l.qty)}</strong>
                  {!checkout && (
                    <button
                      type="button"
                      aria-label={t('Remove') + ' ' + p.name}
                      className="icon error"
                      onClick={() => setCart(cart.filter((x) => x.id !== l.id))}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
                {(!sellable(p) || capacity(p) < l.qty) && (
                  <small className="error">
                    {t('Only {qty} available. Update your cart.').replace(
                      '{qty}',
                      sellable(p) ? capacity(p) : 0,
                    )}
                  </small>
                )}
              </div>
            )
          })}
        </div>
        <aside className="panel stack">
          <h2>{t('Order summary')}</h2>
          <div className="between">
            {t('Subtotal')} <b>{money(total(lines))}</b>
          </div>
          {checkout && !quote && db.rewardPlan.active && (
            <div className="redeem-box stack">
              <strong>
                {member.tier} · {member.balance.toLocaleString()} {t('points')}
              </strong>
              {limit ? (
                <>
                  <div className="between">
                    <Field
                      title={t('Use points · up to {limit}').replace('{limit}', limit)}
                      type="number"
                      min="0"
                      max={limit}
                      placeholder="0"
                      value={redeem}
                      onChange={(e) => usePoints(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => usePoints(redeem ? '' : String(limit))}
                    >
                      {t(redeem ? 'Clear' : 'Use max')}
                    </button>
                  </div>
                  {!validPoints && (
                    <small className="error">
                      {t('Redeem {min} to {limit} points or clear the field.')
                        .replace('{min}', db.rewardPlan.minimum)
                        .replace('{limit}', limit)}
                    </small>
                  )}
                </>
              ) : (
                <small>
                  {t('Minimum {min} points · Up to {cap}% of tyre value.')
                    .replace('{min}', db.rewardPlan.minimum)
                    .replace('{cap}', db.rewardPlan.cap)}
                </small>
              )}
              <small>
                {t('Earn {points} points after payment and completion.').replace(
                  '{points}',
                  projected(invoice.merchandise, member).toLocaleString(),
                )}
                {member.free && ' ' + t('Gold delivery included.')}
              </small>
            </div>
          )}
          <Charges invoice={invoice} />
          <div className="between">
            {t('Delivery')} <b>{checkout ? money(fee) : t('At checkout')}</b>
          </div>
          <div className="rule" />
          <div className="between">
            <h3>{t('Total')}</h3>
            <h2>{money(invoice.grand + fee)}</h2>
          </div>
          <button
            disabled={
              !validPoints ||
              invalid ||
              (checkout && method === 'Credit' && credit.available < invoice.grand + fee)
            }
            className="btn gold"
          >
            {checkout ? t('Place demo order') : user ? t('Checkout') : t('Sign in to check out')}
          </button>
          <small>{t('Demo only. No payment or order will be sent.')}</small>
        </aside>
      </form>
    </main>
  )
}

function Account({ current, cart, setCart }) {
  const { user, db, show, run } = useApp()
  if (current === 'services')
    return (
      <main className="shop-width section">
        <CRM />
      </main>
    )
  if (current === 'garage')
    return (
      <main className="shop-width section">
        <Garage />
      </main>
    )
  if (current === 'statement' && db.statements.customer)
    return (
      <main className="shop-width section">
        <Statements />
      </main>
    )
  const person = db.customers.find((c) => c.id === user.id)
  const orders = db.docs.filter((d) => d.party === user.id && d.type === 'Sale')
  const quotes = db.docs.filter((d) => d.party === user.id && d.type === 'Quote')
  const requests = db.returns.filter((r) => r.party === user.id)
  return (
    <main className="shop-width section stack">
      {current.startsWith('order-') && orders.some((d) => d.id === current.slice(6)) && (
        <div className="hint row" role="status">
          <CheckCircle2 /> {t('Demo order {id} placed successfully.').replace('{id}', current.slice(6))}
        </div>
      )}
      <div className="between wrap">
        <h1>{t('Hi')}, {person?.name || user.name}</h1>
        <div className="row wrap">
          <a className="btn" href="#services">
            {t('Customer services')} ·{' '}
            {reminders(db, dateKey()).filter((x) => x.party === user.id && x.type !== 'Follow-up').length}
          </a>
          <a className="btn" href="#garage">
            {t('My garage')}
          </a>
          {db.statements.customer && (
            <a href="#statement" className="btn dark">
              {t('My statement')}
            </a>
          )}
          <button className="btn" onClick={() => show('My profile', <ContactForm row={person || user} />)}>
            {t('Edit profile')}
          </button>
        </div>
      </div>
      <p>
        Sample orders in this browser. Open an order to view the receipt, track progress or request a return.
      </p>
      {db.ops
        .filter(
          (x) =>
            x.kind === 'approval' &&
            x.action.type === 'checkout' &&
            x.user === user.id &&
            ['Pending', 'Rejected'].includes(x.status),
        )
        .map((x) => (
          <div className="panel stack" key={x.id}>
            <b>
              {x.id} · {money(x.margin.total)} ·{' '}
              {x.status === 'Pending' ? 'Awaiting store review' : 'Checkout declined'}
            </b>
            <small>
              {x.date} · {x.margin.lines.map((l) => l.qty + ' × ' + l.sku).join(', ')} · No stock reserved or
              payment posted.
            </small>
            {x.status === 'Pending' && (
              <button
                className="btn"
                onClick={() =>
                  run({ type: 'operation', op: 'Withdraw checkout', id: x.id }, 'Checkout withdrawn')
                }
              >
                Withdraw checkout
              </button>
            )}
          </div>
        ))}
      <MemberCard />
      <CustomerOptions />
      <Requests current={current} />
      <Tracking {...{ orders, current, cart, setCart }} />
      {quotes.length > 0 && (
        <>
          <h2>{t('My quotations')}</h2>
          {quotes.map((d) => (
            <div className="panel between wrap" key={d.id}>
              <strong>
                {d.id} · {d.date}
              </strong>
              <span>
                {d.lines[0].label} · V{d.version || 1} · {d.status}
              </span>
              {d.signoff ? (
                <>
                  <small>
                    {t('Accepted')} {d.signoff.day}
                  </small>
                  {d.status === 'Open' && d.expiry >= dateKey() && (
                    <a className="btn gold" href={'/store/#quote-' + d.id}>
                      {t('Checkout')}
                    </a>
                  )}
                </>
              ) : (
                d.status === 'Open' &&
                d.expiry >= dateKey() && (
                  <TradeAct
                    op="Accept quotation"
                    title={t('Accept quotation')}
                    params={{ id: d.id, total: d.total }}
                    info={
                      <p>
                        Accept {d.id} for {money(d.total)}? Valid until {d.expiry}.
                      </p>
                    }
                  />
                )
              )}
              <b>{money(d.total)}</b>
              <button className="btn" onClick={() => showDoc(show, d.id)}>
                {t('View quotation')}
              </button>
            </div>
          ))}
        </>
      )}
      {requests.length > 0 && (
        <>
          <h2>Returns & exchanges</h2>
          {requests.map((r) => (
            <div className="between wrap panel" key={r.id}>
              <strong>
                {r.id} · {r.doc}
              </strong>
              <div>
                {r.qty} × {r.label}
                <small>
                  {r.exchange ? 'Exchange for ' + label(item(db, r.exchange)) : 'Refund'} · {r.reason}
                </small>
              </div>
              <Badge>{r.status}</Badge>
            </div>
          ))}
        </>
      )}
    </main>
  )
}
export default function Store({ account }) {
  const { db, user, notify, close } = useApp()
  const current = useHash('shop')
  const cartKey = basketKey(user?.id || 'guest')
  const [cart, setCart, cartWarning, cartCurrent, consumeCart] = useLocalList(cartKey, 'Cart', (ref) =>
    db.docs.some((d) => d.id === ref && d.party === user?.id) ||
    db.ops.some((r) => r.kind === 'approval' && r.id === ref && r.user === user?.id),
  )
  const [guest, clearGuest, guestWarning, guestCurrent, consumeGuest] = useLocalList(basketKey('guest'), 'Guest basket')
  useEffect(() => {
    if (current === 'checkout' || /^(bulk|deal|quote)-/.test(current)) eventHit('Checkout')
  }, [current])
  async function mergeCart() {
    if (!guestCurrent()) return
    const next = structuredClone(cart)
    for (const l of guest) {
      const p = item(db, l.id),
        entry = next.find((x) => x.id === l.id),
        qty = (entry?.qty || 0) + l.qty
      if (!sellable(p) || qty > stock(p) || qty > 999) return notify(t('Check stock before merging.'), true)
      if (entry) entry.qty = qty
      else next.push(l)
    }
    try {
      await withWorkspaceLock(() => consumeGuest({ target: cartKey, result: JSON.stringify(next) }, () => setCart(next)))
    } catch (error) {
      notify(t(error.message), true)
    }
  }
  const [wishes, save, wishesWarning] = useLocalList('hmtp:wishes:' + (user?.id || 'guest'), 'Saved tyres')
  function add(p, n) {
    const prev = cart.find((x) => x.id === p.id)
    const qty = (prev?.qty || 0) + n
    if (!sellable(p) || qty > Math.min(stock(p), 999)) {
      notify('Only ' + stock(p) + ' available. Check your cart.', true)
      return
    }
    if (!setCart([...cart.filter((x) => x.id !== p.id), { id: p.id, qty }])) {
      notify(t('Cart unavailable. Check the saved cart before continuing.'), true)
      return
    }
    eventHit('Cart')
    close()
    notify(n + ' × ' + p.name + ' added to cart')
  }
  const count = sum(cart, (l) => l.qty)
  const toggle = (id) => save(wishes.includes(id) ? wishes.filter((x) => x !== id) : [...wishes, id])
  return (
    <div className="shop" lang={device.read('hmtp:lang') || 'en'}>
      {db.branchName && (
        <div className="shop-width demo-strip">
          {db.branchName} · {db.settings.address}
        </div>
      )}
      <header>
        <div className="shop-width between">
          <div className="row">
            <Logo />
            <nav className="row">
              <a className={account ? '' : 'current'} href="/store/">
                {t('Store')}
              </a>
              <a href="/tyres/">{t('Catalogue')}</a>
              <a href="/">{t('HMTP home')}</a>
            </nav>
          </div>
          <div className="row actions">
            <select
              className="shop-language"
              aria-label={t('Language')}
              value={device.read('hmtp:lang') || 'en'}
              onChange={(e) => {
                device.write('hmtp:lang', e.target.value)
                location.reload()
              }}
            >
              <option value="en">EN</option>
              <option value="si">සිං</option>
              <option value="ta">தமிழ்</option>
            </select>
            <a className="icon" href="/store/#saved" aria-label={t('Saved tyres') + ', ' + wishes.length}>
              <Heart fill={wishes.length ? 'currentColor' : 'none'} />
            </a>
            <a
              className="login-link"
              href={user ? (staff(user) ? '/erp/' : '/account/') : '/login/'}
              aria-label={staff(user) ? 'ERP' : user ? t('My account') : t('Sign in')}
            >
              <UserRound />
              <span>{user ? (staff(user) ? 'ERP' : t('My account')) : t('Sign in')}</span>
            </a>
            {user && (
              <button className="icon" aria-label={t('Sign out')} title={t('Sign out')} onClick={signOut}>
                <LogOut />
              </button>
            )}
            <a className="btn gold" href="/store/#cart" aria-label={t('Cart') + ', ' + count + ' ' + t('items')}>
              <ShoppingCart />
              <span>{t('Cart')}</span>
              {count}
            </a>
          </div>
        </div>
      </header>
      {cartWarning}
      {user?.role === 'Customer' && guestWarning}
      {wishesWarning}
      <div className="rise" key={current}>
        {user?.role === 'Customer' && !guestWarning && guest.length > 0 && (
          <div className="shop-width between panel wrap">
            <b>
              {t('Guest basket')} · {guest.length}
            </b>
            <button className="btn gold" disabled={!!cartWarning} onClick={mergeCart}>
              {t('Merge items')}
            </button>
            <button className="btn" onClick={() => clearGuest([])}>
              {t('Discard')}
            </button>
          </div>
        )}
        {!account && (
          <div className="shop-width">
            <BranchSelector />
          </div>
        )}
        {account ? (
          staff(user) ? (
            <Empty>
              <a href="/erp/">Open ERP</a>
            </Empty>
          ) : (
            <Account {...{ current, cart, setCart }} />
          )
        ) : current.startsWith('quote-') ? (
          <Cart cart={cart} setCart={setCart} checkout quoteId={current.slice(6)} />
        ) : current.startsWith('bulk-') ? (
          <Cart cart={cart} setCart={setCart} checkout bulkId={current.slice(5)} />
        ) : current.startsWith('deal-') ? (
          <Cart cart={cart} setCart={setCart} checkout dealId={current.slice(5)} />
        ) : cartWarning && ['cart', 'checkout'].includes(current) ? (
          <Empty>
            {t('Cart unavailable.')} <a href="/store/">{t('Continue shopping')}</a>
          </Empty>
        ) : ['cart', 'checkout'].includes(current) ? (
          <Cart {...{ cart, setCart, cartCurrent, consumeCart }} checkout={current === 'checkout'} />
        ) : (
          <Browse {...{ add, wishes, toggle }} saved={current === 'saved'} />
        )}
      </div>
      <div className="shop-width">
        <Preferences />
      </div>
      <footer className="shop-width between wrap">
        <a className="link" href="/">
          {t('HMTP home')}
        </a>
        <a className="link" href="/store/">
          {t('Online store')}
        </a>
        <a className="link" href="/tyres/">
          {t('Tyre catalogue')}
        </a>
        <a className="link" href="/login/">
          {t('Account')}
        </a>
        <small>Frontend preview · Colombo, Sri Lanka</small>
      </footer>
    </div>
  )
}

import { freight } from './review/fleet.js'
