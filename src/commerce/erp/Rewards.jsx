import React from 'react'
import { Grid, useApp, Field, Form } from '../context'
import { Page } from './Operations'
import { wallet } from '../rewards'
import { PointsHistory } from '../MemberCard'
function Rules() {
  const { db, run } = useApp(),
    p = db.rewardPlan
  return (
    <Form
      button="Save benefits"
      submit={(data) =>
        run(
          { ...data, type: 'rewardPlan', active: !!data.active, freeDelivery: !!data.freeDelivery },
          'Benefits updated',
        )
      }
    >
      <label>
        <input type="checkbox" name="active" defaultChecked={p.active} /> Enable earning and redemption
      </label>
      <div className="two">
        {[
          ['unit', 'LKR per point'],
          ['minimum', 'Minimum redemption'],
          ['cap', 'Maximum discount (%)'],
          ['silver', 'Silver threshold'],
          ['gold', 'Gold threshold'],
          ['silverBonus', 'Silver earn bonus (%)'],
          ['goldBonus', 'Gold earn bonus (%)'],
        ].map(([k, t]) => (
          <Field
            key={k}
            title={t}
            name={k}
            type="number"
            min={k.endsWith('Bonus') ? 0 : 1}
            required
            defaultValue={p[k]}
          />
        ))}
      </div>
      <label>
        <input type="checkbox" name="freeDelivery" defaultChecked={p.freeDelivery} /> Free delivery for Gold
        members
      </label>
      <small>
        One point is worth Rs. 1. New rates apply to new sales. Tier progress uses earned points after
        returns. Spending points keeps tier progress.
      </small>
    </Form>
  )
}
export function BenefitsButton() {
  const { show } = useApp()
  return (
    <button className="btn gold" onClick={() => show('Loyalty benefits', <Rules />)}>
      Manage benefits
    </button>
  )
}
export function Rewards() {
  const { db, show } = useApp(),
    p = db.rewardPlan
  const rows = db.customers.map((c) => {
    const { balance, tier, lifetime } = wallet(db, c.id)
    return { id: c.id, name: c.name, balance, tier, lifetime }
  })
  return (
    <Page
      title="Customer loyalty"
      note="Points post on completed, fully paid sales. Refunds adjust the original order."
      actions={<BenefitsButton />}
    >
      <div className="three">
        {['Member', 'Silver', 'Gold'].map((tier, i) => (
          <div key={tier} className="panel">
            <small>
              {tier} · {p.active ? 'Active' : 'Paused'}
            </small>
            <h2>{rows.filter((r) => r.tier === tier).length} customers</h2>
            <p>
              {
                [
                  'Standard rate',
                  '+' + p.silverBonus + '% points',
                  '+' + p.goldBonus + '% points' + (p.freeDelivery ? ' · Free delivery' : ''),
                ][i]
              }
            </p>
          </div>
        ))}
      </div>
      <Grid
        cols={['Customer', 'Tier', 'Earned', 'Available', '']}
        rows={rows}
        filename="Loyalty"
        csv={(r) => [r.name, r.tier, r.lifetime, r.balance, '']}
        draw={(r) => [
          r.name,
          r.tier,
          r.lifetime,
          r.balance,
          <button
            className="link"
            onClick={() => show(r.name + ' · Points history', <PointsHistory id={r.id} />, true)}
          >
            History
          </button>,
        ]}
      />
      <small>
        Negative balances reflect returns after points were used. Redemption resumes once the minimum is
        available.
      </small>
    </Page>
  )
}
