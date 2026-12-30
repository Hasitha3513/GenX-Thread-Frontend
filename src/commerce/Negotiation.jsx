import { t } from './suite/locale.js'
import React, { useEffect, useRef, useState } from 'react'
import { MessageCircle, Phone, Send } from 'lucide-react'
import { useApp, Field, Form, Grid, Photo, Badge, Empty } from './context'
import { item, stock, sellable, staff, money, dateKey } from './domain'

export function PriceButton({ p, qty = 1 }) {
  const { show, user } = useApp()
  if (staff(user) || !sellable(p) || stock(p) < 1 || p.price <= 1) return null
  return (
    <button
      className="link ask-price"
      type="button"
      onClick={() => show(t('Request a better price'), <Ask id={p.id} qty={qty} />)}
    >
      <MessageCircle />
      {t('Ask for a better price')}
    </button>
  )
}
export function Ask({ id, qty = 1 }) {
  const { db, user, run } = useApp()
  const p = item(db, id)
  if (!sellable(p) || !stock(p)) return <Empty>Currently unavailable</Empty>
  const phone = db.settings.phone
  return (
    <div className="stack">
      <Photo p={p} />
      <div className="between wrap">
        <strong>{money(p.price)} each</strong>
        <a className="link" href={'tel:' + phone.replace(/[^+0-9]/g, '')}>
          <Phone />
          Call {phone}
        </a>
      </div>
      <small>Call the shop directly or use the demo below. Requests and messages stay in this browser.</small>
      {!user ? (
        <a className="btn gold" href={'/login/?request=' + encodeURIComponent(p.id)}>
          Sign in to request a price
        </a>
      ) : staff(user) ? (
        <a href="/erp/#offers">Open sales desk</a>
      ) : (
        <Form
          button={t('Request price')}
          submit={(data) =>
            run({ ...data, type: 'ask', sku: id }, null, (ref) => {
              eventHit('Quote request')
              location.assign('/account/#request-' + ref)
            })
          }
        >
          <div className="two">
            <Field
              name="qty"
              title={t('Quantity')}
              type="number"
              min="1"
              max={Math.min(stock(p), 999)}
              required
              defaultValue={qty}
            />
            <Field
              name="wanted"
              title={t('Your price per tyre (LKR)')}
              type="number"
              min="1"
              max={p.price - 1}
              required
            />
          </div>
          <div className="two">
            <Field
              name="channel"
              title={t('Discuss by')}
              options={[
                ['Chat', t('Chat')],
                ['Call', t('Phone call')],
              ]}
            />
            <Field
              title={t('Contact number')}
              name="phone"
              required
              type="tel"
              defaultValue={db.customers.find((c) => c.id === user.id)?.phone}
            />
          </div>
          <Field
            name="body"
            title={t('Message (optional)')}
            maxLength="600"
            placeholder="Can you match my budget?"
          />
        </Form>
      )}
    </div>
  )
}
const display = (x) =>
  ['Offered', 'Accepted'].includes(x.status) && x.expiry < dateKey() ? 'Expired' : x.status
function openChat(show, id) {
  show('Price request · ' + id, <Chat id={id} />)
}
function Chat({ id }) {
  const { db, user, run, show } = useApp()
  const x = db.deals.find((t) => t.id === id)
  const desk = staff(user),
    log = useRef(null)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [x?.messages.length])
  if (!x || (!desk && x.party !== user.id)) return <Empty>Request unavailable</Empty>
  const p = item(db, x.sku)
  const canBuy = sellable(p) && stock(p) >= x.qty
  const talking = ['Requested', 'Offered'].includes(x.status)
  const url = '/store/#deal-' + id
  const submit = (type, data = {}) => run({ type, id, ...data }, null, () => openChat(show, id))
  return (
    <div className="stack">
      <Photo p={p} />
      <div className="between wrap">
        <strong>
          {x.qty} {x.qty === 1 ? 'tyre' : 'tyres'} · {money(x.list)} each
        </strong>
        <Badge>{display(x)}</Badge>
      </div>
      {desk ? (
        <div className="between wrap">
          <b>
            {x.name} · {x.channel}
          </b>
          <a className="link" href={'tel:' + x.phone}>
            <Phone />
            {x.phone}
          </a>
        </div>
      ) : (
        <small>Local demo chat · Stock is checked at checkout.</small>
      )}
      <div className="chat-log" ref={log} aria-live="polite">
        {x.messages.map((m, i) => (
          <div key={i} className={desk === (m.side === 'Sales') ? 'outgoing' : ''}>
            <small>
              {m.side} · {m.date}
            </small>
            {m.body}
            {m.amount && <strong>{money(m.amount)} per tyre</strong>}
          </div>
        ))}
      </div>
      {talking && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            if (submit('chat', { body: e.currentTarget.elements.body.value })) e.currentTarget.reset()
          }}
        >
          <input
            name="body"
            aria-label="Chat message"
            placeholder={t('Write a message')}
            required
            maxLength="600"
          />
          <button className="btn dark" aria-label="Send message">
            <Send />
          </button>
        </form>
      )}
      {!canBuy && !x.order && (
        <small className="error">Insufficient available stock for this quantity.</small>
      )}
      {desk && talking && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            submit('offer', Object.fromEntries(new FormData(e.currentTarget)))
          }}
        >
          <div className="two">
            <Field
              title="Unit offer (LKR)"
              name="price"
              type="number"
              required
              min="1"
              max={Math.min(x.list, p.price)}
              defaultValue={Math.min(x.price || x.wanted, p.price)}
            />
            <Field
              title="Valid through"
              name="expiry"
              type="date"
              required
              min={dateKey()}
              defaultValue={dateKey(7)}
            />
          </div>
          <div className="row wrap">
            <button className="btn gold" disabled={!canBuy}>
              Send offer
            </button>
            <button className="btn" type="button" onClick={() => submit('decline')}>
              Decline
            </button>
          </div>
        </form>
      )}
      {!desk && display(x) === 'Offered' && (
        <button
          className="btn gold"
          disabled={!canBuy}
          onClick={() => run({ id, type: 'accept', price: x.price }, null, () => location.assign(url))}
        >
          {t('Accept')} · {money(x.price)} · {t('Checkout')}
        </button>
      )}
      {!desk && display(x) === 'Accepted' && canBuy && (
        <a className="btn gold" href={url}>
          {t('Continue to checkout')}
        </a>
      )}
      {!desk && (talking || x.status === 'Accepted') && (
        <button className="link" onClick={() => submit('withdraw')}>
          {t('Withdraw request')}
        </button>
      )}
      {x.order && <p>Ordered · {x.order}</p>}
    </div>
  )
}
export function Requests({ current }) {
  const { db, user, show } = useApp()
  const desk = staff(user)
  const list = db.deals.filter((x) => desk || x.party === user.id)
  const [status, set] = useState('')
  useEffect(() => {
    if (current?.startsWith('request-') && list.some((x) => x.id === current.slice(8)))
      openChat(show, current.slice(8))
  }, [current])
  if (!desk && !list.length) return null
  if (!desk)
    return (
      <section className="stack">
        <h2>{t('My price requests')}</h2>
        {list.map((x) => (
          <div className="panel between wrap" key={x.id}>
            <div>
              <strong>{x.label}</strong>
              <small>
                {x.id} · {x.qty} × {money(x.price || x.wanted)}
              </small>
            </div>
            <Badge>{display(x)}</Badge>
            <button className="btn" onClick={() => openChat(show, x.id)}>
              <MessageCircle />
              View chat
            </button>
          </div>
        ))}
      </section>
    )
  return (
    <Grid
      cols={['Customer', 'Tyre', 'Qty', 'Requested', 'Offered', 'Status', '']}
      rows={list.filter((x) => !status || display(x) === status)}
      tools={
        <select aria-label="Request status" value={status} onChange={(e) => set(e.target.value)}>
          <option value="">All requests</option>
          {['Requested', 'Offered', 'Accepted', 'Ordered', 'Expired', 'Declined', 'Withdrawn'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      }
      draw={(x) => [
        <>
          <b>{x.name}</b>
          <small>
            {x.channel} · {x.id}
          </small>
        </>,
        x.label,
        x.qty,
        money(x.wanted),
        x.price ? money(x.price) : '—',
        <Badge>{display(x)}</Badge>,
        <button className="btn sm" onClick={() => openChat(show, x.id)}>
          Review
        </button>,
      ]}
    />
  )
}

import { eventHit } from './review/Shop'
