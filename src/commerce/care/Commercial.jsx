import React, { useState } from 'react'
import {
  Act,
  Metrics,
  Table,
  Field,
  Form,
  Inputs,
  dateKey,
  label,
  money,
  note,
  num,
  records,
  select,
  useApp,
  when,
} from '../suite/kit'
import { total } from '../suite/core'
import { branches, demand } from '../suite/management'
import { CategorySelect } from '../tyres/Management'
import { seasons, batchBlocked } from '../../tyreProfile'
import { forecast, offerPrice, vendorReport } from './commercial'
export function Offers() {
  const { db } = useApp(),
    day = dateKey()
  const rules = records(db, 'ageOffer')
  return (
    <>
      <div className="panel stack">
        <h2>Batch age offers</h2>
        <p>
          Apply an online and POS discount only when every unblocked lot of this SKU has a recorded DOT week
          and meets the minimum age. The newest eligible lot determines the age. The offer cannot fall below
          the highest eligible lot cost. The lowest applicable price wins.
        </p>
        <div>
          <Act
            op="Schedule age offer"
            primary
            fields={[
              select(
                'sku',
                'Product & size',
                db.products.filter((x) => x.active && !x.verify && x.price > 0),
                label,
              ),
              num('weeks', 'Minimum age in weeks', undefined, 1, 1500),
              num('rate', 'Discount %', undefined, 1, 90),
              when('start', 'From', day, { min: day }),
              when('end', 'Through', dateKey(14), { min: day }),
              note('Reason / approval reference'),
            ]}
          />
        </div>
      </div>
      <Table
        name="Age-offers"
        headers="Rule|SKU|Age|Discount|Start|Through|Store offer|Status|Reason"
        rows={rules.map((x) => {
          const p = db.products.find((p) => p.id === x.sku),
            offer = offerPrice(db, p, day)
          const state = x.disabled
            ? 'Ended'
            : x.end < day
              ? 'Expired'
              : x.start > day
                ? 'Scheduled'
                : offer?.rule === x.id
                  ? 'Eligible'
                  : 'Waiting for eligible stock'
          return [
            x.id,
            label(p),
            x.weeks + ' w',
            x.rate + '%',
            x.start,
            x.end,
            state === 'Eligible' ? money(offer.price) : '—',
            state,
            x.note,
          ]
        })}
        actions={([id, , , , , , , status]) =>
          !['Ended', 'Expired'].includes(status) && (
            <Act op="End age offer" params={{ id }} fields={[note()]} />
          )
        }
      />
      <a className="link" href="#batches">
        Review batches, holds and missing DOT weeks
      </a>
    </>
  )
}
export function Demand() {
  const { db, root, user } = useApp(),
    [branch, change] = useState(db.branchId || 'HQ'),
    [season, set] = useState(''),
    [category, choose] = useState(''),
    [days, horizon] = useState('30'),
    [factor, adjust] = useState(100)
  const list = user.role === 'Manager' ? branches(root) : [db],
    selected = list.find((x) => (x.branchId || 'HQ') === branch) || db
  const rows = forecast(
    selected,
    dateKey(),
    demand(selected, dateKey(), 90, +days),
    +days,
    season,
    category,
    factor,
  )
  const top = rows.filter((x) => x.estimate || x.order).slice(0, 5),
    max = Math.max(1, ...top.flatMap((r) => [r.order, r.estimate]))
  return (
    <>
      <section className="stack panel">
        <h2>Seasonal demand</h2>
        <div className="care-filter">
          <Field
            title="Branch"
            options={list.map((b) => [b.branchId || 'HQ', b.branchName || 'Head office'])}
            value={branch}
            onChange={(e) => {
              change(e.target.value)
              choose('')
            }}
          />
          <Field
            title="Tyre season"
            value={season}
            options={[['', 'All seasons'], ...seasons, 'Unspecified']}
            onChange={(e) => set(e.target.value)}
          />
          <label className="field">
            Category
            <CategorySelect db={selected} value={category} onChange={choose} />
          </label>
          <Field
            title="Horizon · days"
            value={days}
            options={[14, 30, 60, 90]}
            onChange={(e) => horizon(e.target.value)}
          />
        </div>
        <label className="care-controls">
          Demand factor
          <input
            type="range"
            min="25"
            max="250"
            step="5"
            value={factor}
            onChange={(e) => adjust(+e.target.value)}
          />
          <b>{factor}%</b>
        </label>
        <small>
          Net sales over 90 days projected forward. When branch history covers the comparable period 365 days
          earlier, each period has equal weight. Reorder includes minimum stock and subtracts free and
          incoming units. This simulation does not place orders.
        </small>
      </section>
      <Metrics
        items={[
          ['Net units · 90 days', total(rows, 'sold')],
          ['Projected units', total(rows, 'estimate')],
          ['Inbound', total(rows, 'onOrder')],
          ['Suggested order', total(rows, 'order')],
        ]}
      />
      {top.length > 0 && (
        <section className="panel stack">
          <h3>Highest replenishment needs</h3>
          <small>Dark bars show forecast units. Gold bars show suggested order quantities.</small>
          {top.map((x) => (
            <div key={x.id}>
              <div className="between wrap">
                <small>{x.name}</small>
                <strong>
                  {x.estimate} / {x.order}
                </strong>
              </div>
              <div className="care-bars">
                <i style={{ width: (100 * x.estimate) / max + '%' }} />
                <i style={{ width: (100 * x.order) / max + '%' }} />
              </div>
            </div>
          ))}
        </section>
      )}
      <Table
        name="Seasonal-demand"
        headers="SKU|Product|Season|90 days|Prior period|Forecast|Free|Incoming|Reorder"
        rows={rows.map((x) => [
          x.id,
          x.name,
          x.season,
          x.sold,
          x.year ?? 'No history',
          x.estimate,
          x.stock,
          x.onOrder,
          x.order,
        ])}
      />
    </>
  )
}
export function Suppliers() {
  const { db, show, run } = useApp(),
    list = vendorReport(db),
    lots = db.batches.filter((b) => b.supplier),
    grades = records(db, 'supplierGrade')
  const supplier = (id) => db.suppliers.find((s) => s.id === id)?.name || id
  const lotName = (b) =>
    b.code + ' · ' + supplier(b.supplier) + ' · ' + label(db.products.find((p) => p.id === b.sku))
  function score(b) {
    show(
      'Batch score',
      <Form
        button="Save score"
        submit={(data) =>
          run(
            { ...data, type: 'operation', op: 'Score supplier batch', batch: b.id, supplier: b.supplier },
            'Supplier score saved',
          )
        }
      >
        <b>{lotName(b)}</b>
        <Inputs
          fields={[
            num('quality', 'Quality / 100', undefined, 0, 100),
            num('delivery', 'Delivery / 100', undefined, 0, 100),
            num('documents', 'Documentation / 100', undefined, 0, 100),
            note('Inspection evidence'),
          ]}
        />
      </Form>,
    )
  }
  return (
    <>
      <section className="stack panel">
        <h2>Supplier quality</h2>
        <p>
          Each scored batch has equal weight. Quality, delivery and paperwork each count for a third. Only the
          latest inspection for the current supplier counts. Previous scores remain in the history.
        </p>
        {!lots.length && (
          <a href="#batches" className="link">
            Link a supplier to a received batch to start scoring.
          </a>
        )}
      </section>
      <Table
        name="Supplier-quality"
        headers="Supplier|Linked batches|Scored|On hold or recalled|Score / 100"
        rows={list.map((x) => [x.name, x.count, x.sampled, x.held, x.grade ?? 'Unscored'])}
      />
      <h2>Batch inspections</h2>
      <Table
        headers="ID|Batch|Current restriction"
        rows={lots.map((b) => [b.id, lotName(b), batchBlocked(b) ? 'Blocked' : '—'])}
        actions={([id]) => (
          <button className="btn" onClick={() => score(lots.find((x) => x.id === id))}>
            Score batch
          </button>
        )}
      />
      {grades.length > 0 && (
        <Table
          headers="Date|Supplier|Batch ID|Quality|Delivery|Documents|Evidence|Inspector"
          rows={grades.map((g) => [
            g.date,
            supplier(g.supplier),
            g.batch,
            g.quality,
            g.delivery,
            g.documents,
            g.note,
            g.user,
          ])}
        />
      )}
    </>
  )
}
