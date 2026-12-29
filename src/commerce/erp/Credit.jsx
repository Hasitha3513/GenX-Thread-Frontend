import { LedgerLink } from '../Statements.jsx'
import React from 'react'
import { useApp, Grid, Badge, Form, Field } from '../context'
import { terms } from '../orders.js'
import { dateKey, money, openBalance } from '../domain'
import { Page } from './Operations'
import { DocButton } from '../Documents'
function CreditForm({ id }) {
  const { db, run } = useApp()
  const policy = terms(db, id, dateKey())
  return (
    <Form
      button="Save terms"
      submit={(data) => run({ ...data, type: 'credit', id, enabled: !!data.enabled }, 'Credit terms saved')}
    >
      <div className="two">
        <Field
          name="limit"
          title="Credit limit (LKR)"
          type="number"
          required
          min="0"
          defaultValue={policy.limit}
        />
        <Field
          name="days"
          title="Days to pay"
          type="number"
          min="1"
          max="365"
          required
          defaultValue={policy.days}
        />
      </div>
      <label>
        <input type="checkbox" name="enabled" defaultChecked={policy.enabled} /> Allow credit at checkout
      </label>
      <p>Existing due dates stay unchanged. Overdue credit stops new credit orders.</p>
    </Form>
  )
}
export function Credit() {
  const { db, show } = useApp()
  const day = dateKey()
  const rows = db.customers.map((c) => ({ ...c, ...terms(db, c.id, day) }))
  const docs = db.docs.filter((d) => d.type === 'Sale' && d.dueDate && openBalance(d) > 0)
  const age = (d) => Math.max(0, (Date.parse(day) - Date.parse(d.dueDate)) / 86400000)
  return (
    <Page
      title="Customer credit"
      note="Set account terms and review overdue balances. Select an invoice to record a receipt."
    >
      <Grid
        rows={rows}
        cols={['Customer', 'Limit', 'Used', 'Available', 'Days', 'Credit', '']}
        draw={(r) => [
          r.name,
          money(r.limit),
          money(r.used),
          money(r.available),
          r.days,
          <Badge>{r.overdue ? 'Overdue' : r.enabled ? 'Active' : 'Off'}</Badge>,
          <div className="row">
            <LedgerLink id={r.id} />
            <button
              className="btn sm"
              onClick={() => show(r.name + ' · Credit terms', <CreditForm id={r.id} />)}
            >
              Edit
            </button>
          </div>,
        ]}
      />
      <h2>Credit ageing</h2>
      <Grid
        rows={docs}
        cols={['Invoice', 'Customer', 'Due date', 'Days overdue', 'Balance']}
        filename="Credit ageing"
        draw={(d) => [<DocButton d={d} />, d.name, d.dueDate, age(d), money(openBalance(d))]}
        csv={(d) => [d.id, d.name, d.dueDate, age(d), openBalance(d)]}
      />
    </Page>
  )
}
