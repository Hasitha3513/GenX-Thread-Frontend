import React, { useState, useMemo } from 'react'
import { money, dateKey, sum, item } from '../domain'
import { useApp, Empty, Grid } from '../context'
import { profit } from '../profit.js'
import { DocButton } from '../Documents'
const short = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const colors = ['#137e73', '#f3ac27', '#5269bf', '#c15267', '#4c6379']
const dayName = (date) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
function Trend({ daily }) {
  const [metric, set] = useState('net'),
    [index, hover] = useState(null)
  const values = daily.map((x) => x[metric]),
    max = Math.max(1, ...values),
    min = Math.min(0, ...values)
  const xs = (i) => (i * 600) / (values.length - 1),
    ys = (n) => 164 - (148 * (n - min)) / (max - min)
  const coords = values.map((n, i) => xs(i) + ',' + ys(n)).join(' ')
  const focus = index ?? values.length - 1
  const color = values[focus] < 0 ? '#ba394f' : '#117c70'
  return (
    <div className="panel stack">
      <div className="between wrap">
        <h2>Daily performance</h2>
        <select
          className="metric-select"
          aria-label="Trend metric"
          value={metric}
          onChange={(e) => set(e.target.value)}
        >
          <option value="net">Net profit</option>
          <option value="gross">Gross profit</option>
          <option value="revenue">Revenue</option>
        </select>
      </div>
      <div className="between">
        <b style={{ color }}>{money(values[focus])}</b>
        <small>{dayName(daily[focus].date)}</small>
      </div>
      <div className="profit-plot" onMouseLeave={() => hover(null)}>
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="teal-wash" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#199e89" stopOpacity=".24" />
              <stop offset="1" stopColor="#199e89" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[16, 53, 90, 127, 164].map((y) => (
            <path key={y} d={'M0 ' + y + 'H600'} stroke="#dae3e8" strokeDasharray="4 4" />
          ))}
          <polygon points={'0,164 ' + coords + ' 600,164'} fill="url(#teal-wash)" />
          <path d={'M0 ' + ys(0) + 'H600'} stroke="#8293a3" />
          <polyline
            points={coords}
            stroke="#147e73"
            fill="none"
            strokeWidth="2.6"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <path d={'M' + xs(focus) + ' 10V166'} stroke="#596878" strokeDasharray="3 3" />
        </svg>
        <small className="upper">{short(max)}</small>
        <small className="lower">{short(min)}</small>
        {values.map((n, i) => (
          <button
            type="button"
            aria-label={dayName(daily[i].date) + ' ' + money(n)}
            key={i}
            style={{ left: xs(i) / 6 + '%', width: 100 / values.length + '%' }}
            onClick={() => hover(i)}
            onMouseEnter={() => hover(i)}
            onFocus={() => hover(i)}
          >
            <i
              style={{ top: ys(n) / 1.8 + '%', background: n < 0 ? '#cc4657' : '#137e73' }}
              className={focus === i ? 'point-focus' : ''}
            />
          </button>
        ))}
      </div>
      <div className="between axis">
        {[0, Math.floor(values.length / 2), values.length - 1].map((i) => (
          <small key={i}>{dayName(daily[i].date)}</small>
        ))}
      </div>
    </div>
  )
}
function Mix({ cash }) {
  const [focus, set] = useState('')
  const receipts = cash.filter((c) => c.category === 'Sales' && c.amount > 0)
  const groups = [...new Set(receipts.map((c) => c.method))]
    .map((method, i) => ({
      method,
      color: colors[i % colors.length],
      value: sum(
        receipts.filter((c) => c.method === method),
        (c) => c.amount,
      ),
    }))
    .sort((a, b) => b.value - a.value)
  const all = sum(groups, (g) => g.value)
  let start = 0
  const gradient = groups
    .map((g) => {
      const at = start
      start += (g.value / all) * 100
      return g.color + ' ' + at + '% ' + start + '%'
    })
    .join(',')
  const active = groups.find((g) => g.method === focus)
  return (
    <div className="panel stack">
      <h2>Sales receipts</h2>
      {!all ? (
        <Empty>No receipts in this period</Empty>
      ) : (
        <>
          <div className="receipt-wheel" style={{ background: 'conic-gradient(' + gradient + ')' }}>
            <div>
              <strong>{active ? Math.round((active.value * 100) / all) + '%' : short(all)}</strong>
              <small>{active?.method || 'LKR collected'}</small>
            </div>
          </div>
          <div className="mix-keys">
            {groups.map((g) => (
              <button
                className="between"
                key={g.method}
                aria-pressed={g.method === focus}
                onClick={() => set(focus === g.method ? '' : g.method)}
              >
                <span className="row">
                  <i style={{ background: g.color }} />
                  {g.method}
                </span>
                <b>{money(g.value)}</b>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
export function Insights({ period, cash }) {
  const { db, show } = useApp()
  const daily = useMemo(
    () =>
      Array.from({ length: period }, (_, i) => {
        const date = dateKey(1 - period + i),
          p = profit(db, date, date)
        return { date, net: p.net, gross: p.gross, revenue: p.revenue }
      }),
    [db, period],
  )
  const invoices = db.docs.filter(
    (d) =>
      d.type === 'Sale' &&
      d.status === 'Completed' &&
      (d.completed || d.date) >= daily[0].date &&
      (d.completed || d.date) <= daily.at(-1).date,
  )
  const groups = new Map()
  for (const d of invoices)
    for (const l of d.lines) {
      const name = item(db, l.id).category
      const group = groups.get(name) || { name, qty: 0, docs: new Set() }
      group.docs.add(d)
      group.qty += l.qty
      groups.set(name, group)
    }
  const best = [...groups.values()].sort((a, b) => b.qty - a.qty).slice(0, 5)
  return (
    <>
      <div className="dash-body">
        <Trend daily={daily} />
        <Mix cash={cash} />
      </div>
      <section className="panel stack">
        <div className="between wrap">
          <h2>Top vehicle categories</h2>
          <small>Units on completed sales · select a category for invoices</small>
        </div>
        {!best.length && <Empty>No completed sales</Empty>}
        {best.map((g, i) => (
          <button
            key={g.name}
            className="rank-bar"
            onClick={() =>
              show(
                g.name,
                <Grid
                  compact
                  rows={[...g.docs]}
                  cols={['Invoice', 'Customer', 'Completed', 'Invoice total']}
                  draw={(d) => [<DocButton d={d} />, d.name, d.completed || d.date, money(d.total)]}
                />,
                true,
              )
            }
          >
            <span>{g.name}</span>
            <span className="rank-track">
              <i style={{ background: colors[i], width: (g.qty * 100) / best[0].qty + '%' }} />
            </span>
            <b>{g.qty}</b>
          </button>
        ))}
      </section>
    </>
  )
}
