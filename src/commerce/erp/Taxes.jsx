import React, { useState } from 'react'
import { Plus, Settings2 } from 'lucide-react'
import { useApp, Grid, Form, Field, Badge, Print } from '../context'
import { money, dateKey, sum, permit } from '../domain'
import { taxRegister } from '../billing.js'
import { Page } from './Operations'
function Rule({ rule: r }) {
  const { run } = useApp()
  const fixed = ['VAT', 'SSCL'].includes(r?.id)
  return (
    <Form
      button="Save tax rule"
      submit={(data) =>
        run({ ...data, id: r?.id, enabled: !!data.enabled, type: 'taxRule' }, 'Rule saved for new documents')
      }
    >
      <Field
        name="name"
        title="Code / name"
        required
        defaultValue={r?.name}
        readOnly={fixed}
        maxLength="40"
      />
      <Field
        name="kind"
        title="Treatment"
        disabled={fixed}
        defaultValue={r?.kind}
        options={[
          ['Sale', 'Sales · added to buyer total'],
          ['Purchase', 'Purchase · recoverable input'],
          ['Both', 'Sales and purchase tax'],
          ['Levy', 'Business levy · paid by shop'],
        ]}
      />
      <div className="two">
        <Field
          name="rate"
          title="Rate (%)"
          type="number"
          step="0.01"
          min="0.01"
          max="100"
          required
          defaultValue={r?.rate}
        />
        <Field
          name="base"
          title="Liable share (%)"
          type="number"
          step="0.01"
          min="0.01"
          max="100"
          required
          defaultValue={r?.base ?? 100}
        />
      </div>
      <label>
        <input type="checkbox" name="enabled" defaultChecked={r?.enabled} /> Apply to new documents
      </label>
      <small>
        Illustrative calculation on merchandise after discounts. Freight excluded. Check registration,
        exemptions and recoverability before real use.
      </small>
    </Form>
  )
}
export function TaxSettings() {
  const { db, show } = useApp()
  return (
    <section className="panel stack">
      <div className="between wrap">
        <h2>Tax settings</h2>
        <button className="btn" onClick={() => show('New tax', <Rule />)}>
          <Plus />
          Add tax
        </button>
      </div>
      <p>
        Tax-exclusive sample prices. Issued documents retain their original rates. Business levies reduce
        profit without increasing the customer total.
      </p>
      {db.taxes.map((r) => (
        <div key={r.id} className="between wrap tile">
          <div>
            <strong>{r.name}</strong>
            <small>
              {r.legacy
                ? 'Historical only · repealed 1 Oct 2025'
                : r.kind + ' · ' + r.rate + '% on ' + r.base + '% of merchandise'}
            </small>
          </div>
          <div className="row">
            <Badge>{r.legacy ? 'Archived' : r.enabled ? 'Active' : 'Off'}</Badge>
            {!r.legacy && (
              <button className="btn sm" onClick={() => show('Edit ' + r.name, <Rule rule={r} />)}>
                Edit
              </button>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
export function Taxes() {
  const { db, user, show } = useApp()
  const [month, set] = useState(dateKey().slice(0, 7)),
    rows = taxRegister(db, month + '-01', month + '-31')
  const total = (kind) =>
    sum(
      rows.filter((r) => r.kind === kind),
      (r) => r.amount,
    )
  const csv = (r) => [r.date, r.ref, r.code, r.kind, r.rate, r.base, r.amount]
  return (
    <Page
      title="Tax register"
      note="Completed sales, approved adjustments and fully received purchases. Preview only."
      actions={
        <>
          <input
            type="month"
            aria-label="Tax month"
            value={month}
            onChange={(e) => e.target.value && set(e.target.value)}
          />
          <Print />
          {permit(user, 'taxRule') && (
            <button className="btn" onClick={() => show('Tax settings', <TaxSettings />, true)}>
              <Settings2 />
              Manage
            </button>
          )}
        </>
      }
    >
      <div className="three">
        {['Output', 'Input', 'Business levy'].map((k) => (
          <div key={k} className="panel">
            <small>{k}</small>
            <h2>{money(total(k))}</h2>
          </div>
        ))}
      </div>
      <Grid
        cols={['Date', 'Document', 'Tax', 'Treatment', 'Rate %', 'Base %', 'LKR']}
        rows={rows}
        csv={csv}
        filename={'Tax register ' + month}
        draw={(r) => [...csv(r).slice(0, 6), money(r.amount)]}
      />
      <h2>Current rules</h2>
      <div className="row wrap">
        {db.taxes.map((r) => (
          <span className="tile" key={r.id}>
            {r.name} · {r.legacy ? 'Historical only' : r.enabled ? r.rate + '%' : 'Off'}
          </span>
        ))}
      </div>
      <small>
        Estimates in whole LKR. Check the applicable tax period and input eligibility separately. No return is
        filed.
      </small>
    </Page>
  )
}
