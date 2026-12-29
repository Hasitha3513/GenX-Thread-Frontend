import React, { useState } from 'react'
import { Download, Trophy } from 'lucide-react'
import { money, dateKey } from '../domain'
import { earnings } from '../performance.js'
import { useApp, Field, Form, Grid, exportCSV } from '../context'
import { Page } from './Operations'

function Plan({ agent, month, plan }) {
  const { run } = useApp()
  return (
    <Form
      button="Save plan"
      submit={(data) => run({ ...data, agent, month, type: 'plan' }, 'Monthly plan saved')}
    >
      <Field
        title="Monthly sales target (LKR)"
        name="target"
        type="number"
        required
        min="1"
        defaultValue={plan.target}
      />
      <Field
        title="Commission (%)"
        name="rate"
        type="number"
        required
        min="0"
        max="100"
        step="0.01"
        defaultValue={plan.rate}
      />
      <Field title="Benefit at 100% of target" name="benefit" required defaultValue={plan.benefit} />
      <Field
        title="Benefit amount (LKR)"
        name="bonus"
        type="number"
        min="0"
        required
        defaultValue={plan.bonus}
      />
    </Form>
  )
}
export function Performance() {
  const { db, user, show, run } = useApp()
  const [month, set] = useState(dateKey().slice(0, 7))
  const manager = user.role === 'Manager'
  const team = db.agents.filter((a) => manager || a.id === user.id)
  const scores = team.map((a) => ({ a, ...earnings(db, a.id, month) }))
  function download() {
    exportCSV('Agent earnings ' + month, [
      [
        'Agent',
        'Month',
        'Target',
        'Net sales',
        'Rate %',
        'Commission',
        'Benefit',
        'Earned benefit',
        'Paid',
        'Due',
      ],
      ...scores.map((s) => [
        s.a.name,
        month,
        s.plan.target,
        s.sales,
        s.plan.rate,
        s.commission,
        s.plan.benefit,
        s.benefit,
        s.paid,
        s.balance,
      ]),
    ])
  }
  return (
    <Page
      title={manager ? 'Agent incentives' : 'My performance'}
      note="Completed and fully paid sales, excluding delivery. Approved returns adjust the original earnings month."
      actions={
        <>
          <input
            aria-label="Performance month"
            type="month"
            required
            value={month}
            onChange={(e) => e.target.value && set(e.target.value)}
          />
          {manager && (
            <button className="btn" onClick={download}>
              <Download />
              CSV
            </button>
          )}
        </>
      }
    >
      <div className={manager ? 'agent-cards' : 'stack'}>
        {scores.map(({ a, plan, sales, progress, commission, paid, balance, benefit, lines }) => (
          <article className="panel stack score" key={a.id}>
            <div className="between">
              <div>
                <strong>{a.name}</strong>
                <small>{a.areas.join(' · ')}</small>
              </div>
              {manager && !paid ? (
                <button
                  className="link"
                  onClick={() =>
                    show(a.name + ' · ' + month, <Plan agent={a.id} month={month} plan={plan} />)
                  }
                >
                  Edit plan
                </button>
              ) : null}
            </div>
            <div className="target">
              <div className="between wrap">
                <b>{money(sales)}</b>
                <span className="row">
                  {progress >= 100 && <Trophy />}
                  {progress.toFixed(1)}%
                </span>
              </div>
              <progress aria-label="Monthly achievement" max="100" value={Math.min(100, progress)} />
              <small>
                Target {money(plan.target)} ·{' '}
                {sales >= plan.target ? 'Achieved' : money(plan.target - sales) + ' to go'}
              </small>
            </div>
            <div>
              <div className="between">
                <span>Commission · {plan.rate}%</span>
                <b>{money(commission)}</b>
              </div>
              <div className="between">
                <span>{plan.benefit}</span>
                <b>{money(benefit)}</b>
              </div>
              <small>{money(plan.bonus)} at target</small>
            </div>
            <details>
              <summary>{lines.length} eligible sales</summary>
              {lines.map((t) => (
                <div key={t.id} className="between">
                  <small>
                    {t.id} · {t.name}
                  </small>
                  {money(t.net)}
                </div>
              ))}
            </details>
            <div className="between wrap">
              <div>
                <small>Paid {money(paid)}</small>
                <strong>
                  {balance < 0 ? 'Overpaid ' : 'Due '}
                  {money(Math.abs(balance))}
                </strong>
              </div>
              {manager && balance > 0 && (
                <button
                  className="btn gold"
                  onClick={() =>
                    show(
                      'Record payout',
                      <Form
                        button="Confirm cash payout"
                        submit={() =>
                          run({ type: 'payout', agent: a.id, month, amount: balance }, 'Payout recorded')
                        }
                      >
                        <p>
                          {a.name} · {month} · {money(balance)}. This records an expense and locks this
                          month’s plan.
                        </p>
                      </Form>,
                    )
                  }
                >
                  Pay incentive
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {manager && (
        <Grid
          cols={['Reference', 'Paid on', 'Agent', 'Month', 'Amount']}
          rows={db.payouts.filter((x) => x.month === month)}
          draw={(p) => [p.id, p.date, team.find((a) => a.id === p.agent)?.name, p.month, money(p.amount)]}
          compact
        />
      )}
    </Page>
  )
}
