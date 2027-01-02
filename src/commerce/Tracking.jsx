import { Trips } from './advanced/Trade'
import { t } from './suite/locale.js'
import React, { useState } from 'react'
import { Check, Truck, PackageCheck, RotateCcw, ScanLine } from 'lucide-react'
import { saleTerms } from './statements.js'
import { tracking, passport } from './orders.js'
import { Amendments } from './review/Shop'
import { free } from './suite/crm.js'
import { dateKey as today } from './domain.js'
import { useApp, Photo, Badge, Empty } from './context'
import { item, sellable, money, openBalance } from './domain'
import { showDoc } from './Documents'
function Passport({ id }) {
  const { db, user } = useApp()
  const d = db.docs.find((d) => d.id === id && d.party === user.id && d.status === 'Completed')
  if (!d) return <Empty>Order unavailable</Empty>
  return (
    <div className="stack">
      <small>
        {d.id} · {d.completed || d.date} · Purchase details
      </small>
      {d.lines.map((l) => (
        <div className="tile stack" key={l.id}>
          <Photo p={item(db, l.id)} />
          <b>{l.label}</b>
          <small>
            SKU {l.id} · {item(db, l.id).construction}
          </small>
          {l.parts ? (
            passport(db, l).map((x, i) => (
              <div key={i}>
                Batch {x.batch} · {x.qty} {x.qty === 1 ? 'unit' : 'units'}
              </div>
            ))
          ) : (
            <small>Batch tracking unavailable for this earlier sale.</small>
          )}
        </div>
      ))}
      <small>
        Original issue record. Check exchange history on the invoice. This is a demo record, not a warranty
        certificate.
      </small>
    </div>
  )
}
export function Tracking({ orders, current, cart, setCart }) {
  const { db, show, notify, user } = useApp()
  const [view, set] = useState('All orders')
  const active = (d) => !['Completed', 'Cancelled'].includes(d.status)
  const list = orders.filter(
    (d) => view === 'All orders' || (view === 'In progress' ? active(d) : view === d.status),
  )
  function reorder(d) {
    const next = cart.map((x) => ({ ...x }))
    for (const l of d.lines) {
      const p = item(db, l.id),
        line = next.find((x) => x.id === l.id)
      const qty = (line?.qty || 0) + l.qty
      if (!sellable(p) || free(db, p, today(), user.id) < qty || qty > 999) {
        notify('Check availability for ' + l.label + '. Your cart is unchanged.', true)
        return
      }
      if (line) line.qty = qty
      else next.push({ id: l.id, qty })
    }
    if (setCart(next)) location.assign('/store/#cart')
  }
  return (
    <section className="stack">
      <div className="between wrap">
        <h2>{t('My orders')}</h2>
        <select aria-label={t('Order status')} value={view} onChange={(e) => set(e.target.value)}>
          {['All orders', 'In progress', 'Completed', 'Cancelled'].map((x) => (
            <option key={x} value={x}>{t(x)}</option>
          ))}
        </select>
      </div>
      {!list.length && (
        <Empty>
          {t('No matching orders.')}{' '}
          <a href="/store/" className="link">
            {t('Browse tyres')}
          </a>
        </Empty>
      )}
      {list.map((d) => {
        const delivery = d.delivery === 'Delivery',
          status = tracking(d)
        const steps = [
          'Placed',
          'Confirmed',
          ...(delivery
            ? ['Ready for dispatch', 'Out for delivery', 'Delivered']
            : ['Ready to collect', 'Collected']),
        ]
        const at = status === 'Delivery attempted' ? 3 : steps.indexOf(status)
        const agent = db.agents.find((x) => x.id === d.agent)
        return (
          <article
            key={d.id}
            className={'panel stack order-ticket ' + (current === 'order-' + d.id ? 'fresh' : '')}
          >
            <div className="between wrap">
              <div>
                <small>
                  {d.id} · {d.date} · {t(d.delivery)} {d.area}
                </small>
                <h3>
                  {d.lines[0].label} {d.lines.length > 1 ? ' + ' + (d.lines.length - 1) : ''}
                </h3>
              </div>
              <div>
                <b>{money(d.total)}</b>
                <small>
                  {d.status === 'Cancelled'
                    ? t('Cancelled')
                    : openBalance(d)
                      ? money(openBalance(d)) + ' · ' + t('Balance') + (d.dueDate ? ' ' + d.dueDate : '')
                      : t('Paid')}{' '}
                  · {t(saleTerms(d))}
                </small>
              </div>
            </div>
            {d.online && (
              <>
                <small>
                  {d.pickupDay} {d.pickupTime}
                </small>
                <Amendments order={d} />
              </>
            )}
            {d.online && at >= 0 && (
              <ol className="shipment" aria-label={t('Order progress')}>
                {steps.map((s, i) => (
                  <li
                    key={s}
                    className={i <= at ? 'reached' : ''}
                    aria-current={i === at ? 'step' : undefined}
                  >
                    <span>{i < at || !active(d) ? <Check /> : i + 1}</span>
                    <div>
                      {t(s)}
                      <small>{d.timeline?.findLast((x) => x.label === s)?.date || (!i ? d.date : '')}</small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <div className="between wrap">
              <div className="row wrap">
                {delivery && (d.trips || d.confirmation || d.retries) && <Trips d={d} customer />}
                <Badge>{t(d.online ? status : d.status)}</Badge>
                {active(d) &&
                  (delivery ? (
                    <small>{agent ? t('Agent') + ' · ' + agent.name : t('Awaiting assignment')}</small>
                  ) : (
                    <small>{t('Pickup')} · {db.settings.address}</small>
                  ))}
                {status === 'Delivery attempted' && (
                  <a className="link" href={'tel:' + db.settings.phone.replace(/[^0-9+]/g, '')}>
                    {t('Arrange redelivery')}
                  </a>
                )}
              </div>
              <div className="row wrap">
                {d.status === 'Completed' && (
                  <>
                    <button className="link" onClick={() => show(t('Tyre passport'), <Passport id={d.id} />)}>
                      <ScanLine />
                      {t('Tyre passport')}
                    </button>
                    <button className="btn sm" onClick={() => reorder(d)}>
                      <RotateCcw />
                      {t('Buy again')}
                    </button>
                  </>
                )}
                <button className="btn dark sm" onClick={() => showDoc(show, d.id)}>
                  {delivery ? <Truck /> : <PackageCheck />}
                  {t('View order')}
                </button>
              </div>
            </div>
            {!!d.timeline?.length && (
              <details>
                <summary>{t('Tracking history')}</summary>
                {d.timeline.map((x, i) => (
                  <small key={i}>
                    {x.date} · {t(x.label)}
                  </small>
                ))}
              </details>
            )}
          </article>
        )
      })}
      <small>
        {t('Buy again adds the original tyre sizes at current prices. Offers and point discounts are reviewed separately at checkout.')}
      </small>
    </section>
  )
}
