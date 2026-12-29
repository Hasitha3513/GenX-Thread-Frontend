import React, { useState } from 'react'
import { Page, NewDoc } from './Operations'
import { money, held, sum, dateKey } from '../domain'
import { Grid, Form, Field, Badge, useApp } from '../context'
import { showDoc } from '../Documents'
export function Cheques() {
  const { db, show, run } = useApp()
  const [filter, set] = useState('')
  const rows = db.cheques.filter((c) => !filter || filter === c.status)
  function change(c, status) {
    const rejected = ['Bounced', 'Withdrawn'].includes(status)
    show(
      status + ' · ' + c.code,
      <Form
        button={'Mark ' + status.toLowerCase()}
        submit={(data) => run({ ...data, id: c.id, type: 'cheque', status }, 'Cheque updated')}
      >
        <p>
          {c.bank} · {c.doc} · {money(c.amount)}
        </p>
        {rejected ? (
          <Field title="Reason" name="reason" required />
        ) : (
          <p>
            {status === 'Cleared'
              ? 'Record this amount as received against the invoice.'
              : 'Keep this invoice outstanding until the bank confirms clearance.'}
          </p>
        )}
      </Form>,
    )
  }
  return (
    <Page
      title="Cheque register"
      note={
        money(sum(db.cheques.filter(held), (c) => c.amount)) +
        ' awaiting clearance · Only cleared cheques count as receipts.'
      }
      actions={<NewDoc kind="Sale" />}
    >
      <Grid
        cols={['Cheque', 'Invoice', 'Customer', 'Cheque date', 'Amount', 'Status', 'Actions']}
        filename="Cheques"
        rows={rows}
        tools={
          <select aria-label="Cheque status" value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">All statuses</option>
            {['Pending', 'Deposited', 'Cleared', 'Bounced', 'Withdrawn'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        }
        draw={(c) => [
          <>
            <b>{c.code}</b>
            <small>{c.bank}</small>
          </>,
          <button className="link" onClick={() => showDoc(show, c.doc)}>
            {c.doc}
          </button>,
          c.name,
          c.due,
          money(c.amount),
          <>
            <Badge>{c.status}</Badge>
            <small>{c.reason || c.updated}</small>
          </>,
          held(c) && (
            <div className="row wrap">
              {(c.status === 'Pending' ? ['Deposited', 'Withdrawn'] : ['Cleared', 'Bounced']).map((s) => (
                <button
                  className="btn sm"
                  key={s}
                  disabled={s === 'Deposited' && c.due > dateKey()}
                  onClick={() => change(c, s)}
                >
                  {{ Deposited: 'Deposit', Cleared: 'Clear', Bounced: 'Bounce', Withdrawn: 'Withdraw' }[s]}
                </button>
              ))}
            </div>
          ),
        ]}
        csv={(c) => [
          c.bank + ' · ' + c.code,
          c.doc,
          c.name,
          c.due,
          c.amount,
          c.status,
          c.reason || c.updated,
        ]}
      />
    </Page>
  )
}
