import React from 'react'
import { Gift, History, Coins, Truck } from 'lucide-react'
import { Grid, useApp } from './context'
import { wallet } from './rewards'
import { terms } from './orders'
import { money, dateKey } from './domain'
export function PointsHistory({ id }) {
  const { db } = useApp()
  const rows = wallet(db, id).entries
  return (
    <Grid
      compact
      cols={['Date', 'Order', 'Activity', 'Points']}
      rows={rows}
      draw={(x) => [
        x.date,
        x.ref,
        x.label,
        <b className={x.points >= 0 ? 'positive' : 'error'}>
          {x.points > 0 ? '+' : ''}
          {x.points}
        </b>,
      ]}
    />
  )
}
export function MemberCard() {
  const { db, user, show } = useApp()
  const m = wallet(db, user.id),
    p = db.rewardPlan,
    c = terms(db, user.id, dateKey())
  return (
    <section className="member-card">
      <div className="stack">
        <div className="row">
          <Gift />
          HMTP Rewards <span>{m.tier}</span>
        </div>
        <strong>
          {m.balance.toLocaleString()} <em>points</em>
        </strong>
        {m.next ? (
          <div>
            <progress value={Math.max(0, m.lifetime)} max={m.next} aria-label="Tier progress" />
            <small>
              {(m.next - m.lifetime).toLocaleString()} more earned points to{' '}
              {m.tier === 'Member' ? 'Silver' : 'Gold'}
            </small>
          </div>
        ) : (
          <small>Gold tier reached · {m.lifetime.toLocaleString()} qualifying points</small>
        )}
        <button
          className="link"
          onClick={() => show('Points activity', <PointsHistory id={user.id} />, true)}
        >
          <History />
          Points history
        </button>
      </div>
      <div className="stack">
        <h3>{p.active ? 'Member benefits' : 'New rewards paused'}</h3>
        {p.active && (
          <>
            <div className="row">
              <Coins />
              <div>
                1 point per {money(p.unit)}
                {m.bonus ? ' · ' + m.bonus + '% bonus' : ''}
                <small>
                  1 point = Rs. 1 · Redeem from {p.minimum} points, up to {p.cap}%.
                </small>
              </div>
            </div>
            <small>
              Silver at {p.silver.toLocaleString()} points · +{p.silverBonus}% earned
              <br />
              Gold at {p.gold.toLocaleString()} points · +{p.goldBonus}% earned
              {p.freeDelivery ? ' and free delivery' : ''}
            </small>
          </>
        )}
        {c.enabled && (
          <div className="row">
            <Truck />
            <span>
              Credit available · {money(c.available)}
              <small>
                {c.overdue ? 'Settle overdue invoices to resume credit.' : c.days + ' days to pay'}
              </small>
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
