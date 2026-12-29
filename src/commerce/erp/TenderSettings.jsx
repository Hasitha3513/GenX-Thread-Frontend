import React from 'react'
import { useApp } from '../context'
import { tenderLabels } from '../orders.js'
export function TenderSettings() {
  const { db, run } = useApp(),
    cfg = db.tenders
  return (
    <section className="panel stack">
      <h2>Payment options</h2>
      <p>
        Choose how customers can pay online, at the counter and on outstanding invoices. Existing invoices
        keep their original terms.
      </p>
      <form
        className="form"
        key={JSON.stringify(cfg)}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          run(
            {
              type: 'tenderSettings',
              online: data.getAll('online'),
              counter: data.getAll('counter'),
              receipts: data.getAll('receipts'),
              checkCounterCredit: data.has('checkCounterCredit'),
            },
            'Payment options saved',
          )
        }}
      >
        <div className="three" style={{ alignItems: 'start' }}>
          {[
            ['online', 'Store checkout'],
            ['counter', 'Counter sales'],
            ['receipts', 'Invoice receipts'],
          ].map(([k, heading]) => (
            <div key={k} role="group" aria-label={heading} className="stack tile">
              <h3>{heading}</h3>
              {tenderLabels[k].map(([value, label]) => (
                <label className="row" key={value}>
                  <input type="checkbox" name={k} value={value} defaultChecked={cfg[k].includes(value)} />
                  {label}
                </label>
              ))}
            </div>
          ))}
        </div>
        <label className="row">
          <input type="checkbox" name="checkCounterCredit" defaultChecked={cfg.checkCounterCredit} />
          Require approved credit limits and terms on new counter credit sales
        </label>
        <small>
          Online credit always requires approval. Manage each limit and due period in Customer credit. Keep a
          non-credit method for both delivery and pickup. Bank transfers at checkout require bank receipts.
          Accounts and Manager can still verify transfers on existing orders.
        </small>
        <button className="btn gold">Save payment options</button>
      </form>
    </section>
  )
}
