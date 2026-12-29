import React, { useState } from 'react'
import { LockKeyhole, Plus } from 'lucide-react'
import { Grid, Badge, useApp, Form, Field, Print } from '../context'
import { dateKey, money, sum, permit, openBalance } from '../domain'
import { ledger, trial, journalAccounts } from '../books.js'
import { Page } from './Operations'
import { DocButton } from '../Documents'
function NewJournal() {
  const { run, db } = useApp()
  return (
    <Form
      button="Submit for review"
      submit={(data) => run({ ...data, type: 'journal' }, 'Awaiting a second operator')}
    >
      <div className="two">
        <Field
          name="date"
          title="Posting date"
          type="date"
          required
          max={dateKey()}
          defaultValue={dateKey()}
        />
        <Field name="amount" title="Amount (LKR)" type="number" required min="1" />
      </div>
      <Field title="Debit" name="debit" options={journalAccounts} />
      <Field title="Credit" name="credit" options={journalAccounts} defaultValue={journalAccounts[1]} />
      <Field title="Narration" name="note" required maxLength="180" />
      <small>
        Use this for non-cash adjustments. A different Accounts or Manager user must approve it.{' '}
        {db.closedThrough && 'Closed through ' + db.closedThrough}
      </small>
    </Form>
  )
}
function CloseBooks() {
  const { run, db } = useApp()
  return (
    <Form
      button="Update close date"
      submit={(data) => run({ ...data, type: 'period' }, 'Close date updated')}
    >
      <Field
        name="through"
        title="Close through"
        type="date"
        max={dateKey(-1)}
        defaultValue={db.closedThrough}
      />
      <p>Prevents journal postings on or before the chosen date. Clear it to reopen.</p>
    </Form>
  )
}
export function Books() {
  const { db, user, show, run } = useApp()
  const [tab, set] = useState('Ledger'),
    [from, start] = useState(dateKey(-29)),
    [to, end] = useState(dateKey()),
    [account, select] = useState('')
  const rows = ledger(db, from, to),
    balances = trial(rows)
  const open = db.docs.filter((d) => (d.type === 'Sale' || d.status === 'Received') && openBalance(d) > 0)
  const pending = db.journals.filter((j) => j.status === 'Pending')
  function review(j, approve) {
    show(
      (approve ? 'Post ' : 'Reject ') + j.id,
      <Form
        button={approve ? 'Post journal' : 'Reject journal'}
        submit={() => run({ type: 'reviewJournal', id: j.id, approve }, 'Review saved')}
      >
        <p>
          {j.note} · {j.date}
        </p>
        <b>
          {j.debit} / {j.credit} · {money(j.amount)}
        </b>
      </Form>,
    )
  }
  return (
    <Page
      title="Accounting"
      note={
        db.closedThrough ? 'Closed through ' + db.closedThrough : 'General ledger and account movements · LKR'
      }
      actions={
        <>
          <Print />
          {permit(user, 'period') && (
            <button className="btn" onClick={() => show('Posting period', <CloseBooks />)}>
              <LockKeyhole />
              Period
            </button>
          )}
          <button className="btn gold" onClick={() => show('New journal', <NewJournal />)}>
            <Plus />
            New journal
          </button>
        </>
      }
    >
      <div className="three">
        {[
          ['Receivables', 'Sale'],
          ['Payables', 'Purchase'],
        ].map(([title, type]) => (
          <button className="panel between" key={type} onClick={() => set('Open items')}>
            <span>{title}</span>
            <b>
              {money(
                sum(
                  open.filter((d) => d.type === type),
                  openBalance,
                ),
              )}
            </b>
          </button>
        ))}
        <button className="panel between" onClick={() => set('Journals')}>
          Pending review <b>{pending.length}</b>
        </button>
      </div>
      <div className="between wrap">
        <div className="row wrap noprint">
          {['Ledger', 'Trial balance', 'Journals', 'Open items'].map((x) => (
            <button className={'btn ' + (x === tab ? 'dark' : '')} key={x} onClick={() => set(x)}>
              {x}
            </button>
          ))}
        </div>
        {['Ledger', 'Trial balance'].includes(tab) && (
          <div className="row wrap range">
            <Field
              title="From"
              type="date"
              max={to}
              value={from}
              onChange={(e) => e.target.value && start(e.target.value)}
            />
            <Field
              title="To"
              min={from}
              type="date"
              value={to}
              onChange={(e) => e.target.value && end(e.target.value)}
            />
          </div>
        )}
      </div>
      {tab === 'Ledger' && (
        <Grid
          key={tab}
          filename="General ledger"
          cols={['Date', 'Reference', 'Debit', 'Credit', 'Amount', 'Narration']}
          rows={rows.filter((r) => !account || [r.credit, r.debit].includes(account))}
          tools={
            <select aria-label="Account" value={account} onChange={(e) => select(e.target.value)}>
              <option value="">All accounts</option>
              {[...new Set([...balances.map((b) => b.name), account].filter(Boolean))].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          }
          draw={(r) => [r.date, r.ref, r.debit, r.credit, money(r.amount), r.note]}
          csv={(r) => [r.date, r.ref, r.debit, r.credit, r.amount, r.note]}
        />
      )}
      {tab === 'Trial balance' && (
        <>
          <Grid
            key={tab}
            filename="Trial balance"
            cols={['Account', 'Debit activity', 'Credit activity', 'Net debit', 'Net credit']}
            rows={balances}
            pageSize={50}
            draw={(b) => [
              <button
                className="link"
                onClick={() => {
                  select(b.name)
                  set('Ledger')
                }}
              >
                {b.name}
              </button>,
              ...['dr', 'cr', 'debit', 'credit'].map((k) => money(b[k])),
            ]}
            csv={(b) => [b.name, b.dr, b.cr, b.debit, b.credit]}
          />
          <div className="between wrap panel">
            <b>Period totals</b>
            <span>Debit {money(sum(balances, (b) => b.debit))}</span>
            <span>Credit {money(sum(balances, (b) => b.credit))}</span>
          </div>
        </>
      )}
      {tab === 'Journals' && (
        <Grid
          key={tab}
          cols={['Journal', 'Date', 'Debit / credit', 'Narration', 'Amount', 'Review', '']}
          rows={db.journals}
          draw={(j) => [
            j.id,
            j.date,
            j.debit + ' / ' + j.credit,
            j.note,
            money(j.amount),
            <>
              <Badge>{j.status}</Badge>
              <small>
                {j.user} {j.reviewer && '· ' + j.reviewer}
              </small>
            </>,
            j.status === 'Pending' ? (
              user.id === j.user ? (
                'Awaiting another user'
              ) : (
                <div className="row">
                  <button className="btn sm" onClick={() => review(j, true)}>
                    Approve
                  </button>
                  <button className="btn sm" onClick={() => review(j, false)}>
                    Reject
                  </button>
                </div>
              )
            ) : (
              j.reviewed
            ),
          ]}
        />
      )}
      {tab === 'Open items' && (
        <Grid
          key={tab}
          filename="Open balances"
          cols={['Document', 'Type', 'Party', 'Date', 'Due date', 'Balance']}
          rows={open}
          draw={(d) => [<DocButton d={d} />, d.type, d.name, d.date, d.dueDate || '—', money(openBalance(d))]}
          csv={(d) => [d.id, d.type, d.name, d.date, d.dueDate, openBalance(d)]}
        />
      )}
      <small>
        Ledger and trial balance show period movements without opening balances. Purchase entries post on full
        receipt. Receivables, payables and journal reviews show current balances across all dates.
      </small>
    </Page>
  )
}
