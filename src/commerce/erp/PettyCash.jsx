import React, { useState } from 'react'
import { Plus, Settings2, Wallet } from 'lucide-react'
import { useApp, Field, Badge, Form, Grid, Print } from '../context'
import { dateKey, money, sum, permit } from '../domain'
import { pettyBalance, mayPostPetty } from '../petty.js'
import { Page } from './Operations'

function PolicyForm() {
  const { db, run } = useApp(),
    cfg = db.pettyPolicy
  return (
    <Form
      button="Save petty cash settings"
      submit={(data) =>
        run(
          {
            ...data,
            type: 'pettySettings',
            active: !!data.active,
            accounts: !!data.accounts,
            transfers: !!data.transfers,
            requireReceipt: !!data.requireReceipt,
          },
          'Petty cash settings updated',
        )
      }
    >
      <div className="two">
        <Field name="name" title="Fund name" required maxLength={60} defaultValue={cfg.name} />
        <Field name="custodian" title="Custodian" required maxLength={60} defaultValue={cfg.custodian} />
        {[
          ['limit', 'Float limit', 1],
          ['low', 'Low cash alert', 0],
          ['expenseLimit', 'Maximum expense', 1],
          ['approval', 'Accounts can spend without approval up to', 0],
        ].map(([key, label, min]) => (
          <Field
            key={key}
            name={key}
            title={label + ' (LKR)'}
            type="number"
            min={min}
            max={1000000000}
            defaultValue={cfg[key]}
            required
          />
        ))}
      </div>
      <Field title="Expense categories · one per line">
        <textarea
          name="categories"
          rows="5"
          maxLength={600}
          defaultValue={cfg.categories.join('\n')}
          required
        />
      </Field>
      {[
        ['active', 'Allow new postings'],
        ['accounts', 'Accounts can submit expenses and count cash'],
        ['transfers', 'Allow Accounts to top up and return funds'],
        ['requireReceipt', 'Require a receipt reference for expenses'],
      ].map(([key, label]) => (
        <label key={key} className="row">
          <input type="checkbox" name={key} defaultChecked={cfg[key]} />
          {label}
        </label>
      ))}
      <small>
        Set the approval threshold to zero for review of every Accounts expense. Managers can post directly
        within the expense limit. Pausing keeps the history available.
      </small>
    </Form>
  )
}
export function PettySettings() {
  const { db, show } = useApp(),
    cfg = db.pettyPolicy
  return (
    <section className="panel between wrap">
      <div>
        <h2>Petty cash</h2>
        <p>
          {cfg.name} · {cfg.custodian}
        </p>
        <small>
          Float limit {money(cfg.limit)} · Expenses up to {money(cfg.expenseLimit)}
        </small>
      </div>
      <button className="btn" onClick={() => show('Petty cash settings', <PolicyForm />, true)}>
        <Settings2 />
        Manage petty cash
      </button>
    </section>
  )
}
const labels = { Expense: 'New expense', 'Top-up': 'Top up', Return: 'Return funds', Count: 'Count cash' }
function VoucherForm({ kind, expected }) {
  const { db, user, run } = useApp(),
    cfg = db.pettyPolicy
  const [amount, set] = useState('')
  const approval = kind === 'Expense' && user.role !== 'Manager' && Number(amount) > cfg.approval
  const max =
    kind === 'Top-up'
      ? cfg.limit - expected
      : kind === 'Expense'
        ? Math.min(cfg.expenseLimit, expected)
        : kind === 'Return'
          ? expected
          : 1000000000
  return (
    <Form
      button={approval ? 'Submit for approval' : kind === 'Count' ? 'Save count' : 'Post voucher'}
      submit={(data) =>
        run(
          { ...data, type: 'petty', kind, expected },
          approval ? 'Sent to Manager for approval' : 'Petty cash updated',
        )
      }
    >
      <div className="between">
        <strong>{cfg.name}</strong>
        <span>{money(expected)} on hand</span>
      </div>
      {kind === 'Expense' && (
        <>
          <Field title="Category" name="category" options={cfg.categories} required />
          <Field title="Paid to" name="payee" maxLength={80} required />
          <Field
            title={'Receipt reference' + (cfg.requireReceipt ? '' : ' (optional)')}
            name="receipt"
            maxLength={60}
            required={cfg.requireReceipt}
          />
        </>
      )}
      <Field
        type="number"
        name="amount"
        title={kind === 'Count' ? 'Counted cash (LKR)' : 'Amount (LKR)'}
        required
        min={kind === 'Count' ? 0 : 1}
        max={max}
        value={amount}
        onChange={(e) => set(e.target.value)}
      />
      {kind === 'Count' ? (
        <p>
          {amount !== '' ? 'Difference ' + money(Number(amount) - expected) + ' · ' : ''}Counting does not
          change the book balance. Investigate any difference before posting a correction.
        </p>
      ) : (
        <small>
          Up to {money(max)} ·{' '}
          {kind === 'Expense'
            ? approval
              ? 'Manager approval required'
              : 'Posts to operating expenses'
            : kind === 'Top-up'
              ? 'Transfer from cash & bank'
              : 'Transfer back to cash & bank'}
        </small>
      )}
      <Field title={kind === 'Count' ? 'Count notes' : 'Description'} name="note" maxLength={140} required />
    </Form>
  )
}
function Review({ id, action }) {
  const { db, run } = useApp()
  const v = db.vouchers.find((x) => x.id === id)
  return (
    <Form
      button={action + ' voucher'}
      submit={(data) =>
        run(
          {
            ...data,
            id,
            type: action === 'Reverse' ? 'pettyReverse' : 'pettyReview',
            approve: action === 'Approve',
          },
          'Voucher updated',
        )
      }
    >
      <strong>
        {v.kind} · {money(v.amount)}
      </strong>
      <p>
        {v.payee} {v.note}
      </p>
      {action === 'Approve' ? (
        <small>Posts the expense today and reduces available cash.</small>
      ) : (
        <Field title="Reason" name="reason" required maxLength={100} />
      )}
      {action === 'Reverse' && <small>Posts an opposite entry today and keeps the original voucher.</small>}
    </Form>
  )
}
function Slip({ id }) {
  const { db, user, show } = useApp(),
    v = db.vouchers.find((x) => x.id === id)
  const field = (label, value) =>
    value != null && value !== '' ? (
      <div className="between wrap">
        <small>{label}</small>
        <b>{value}</b>
      </div>
    ) : null
  const action = (act) => (
    <button
      className={'btn ' + (act === 'Approve' ? 'gold' : '')}
      onClick={() => show(act + ' ' + id, <Review id={id} action={act} />)}
    >
      {act}
    </button>
  )
  return (
    <div className="stack">
      <div>
        <small>
          {db.settings.name} · {v.fund}
        </small>
        <h2>
          {v.kind} · {money(v.amount)}
        </h2>
      </div>
      {field('Voucher', v.id)}
      {field('Created', v.date + ' · ' + v.user)}
      {field('Custodian', v.custodian)}
      {field('Status', v.status)}
      {field('Paid to', v.payee)}
      {field('Category', v.category)}
      {field('Receipt', v.receipt)}
      {field('Description', v.note)}
      {field('Reviewer', v.reviewer)}
      {field('Reviewed', v.reviewed)}
      {field('Reason', v.reason)}
      {field('Reverses', v.reverses)}
      {field('Reversed by', v.reversedBy)}
      {field('Posted on', v.posted)}
      {v.variance != null && field('Count difference', money(v.variance))}
      {v.balance != null && field('Book balance after entry', money(v.balance))}
      <div className="row wrap noprint">
        <Print />
        {v.status === 'Pending' && permit(user, 'pettyReview') && (
          <>
            {db.pettyPolicy.active && action('Approve')}
            {action('Reject')}
          </>
        )}
        {v.status === 'Posted' &&
          !v.reverses &&
          !v.reversedBy &&
          v.kind !== 'Count' &&
          db.pettyPolicy.active &&
          permit(user, 'pettyReverse') &&
          action('Reverse')}
      </div>
    </div>
  )
}
export function PettyCash() {
  const { db, user, show } = useApp(),
    cfg = db.pettyPolicy
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [filter, set] = useState('All'),
    [category, pick] = useState('')
  const balance = pettyBalance(db)
  const pending = db.vouchers.filter((v) => v.status === 'Pending')
  const lastCount = db.vouchers.find((v) => v.kind === 'Count')
  const period = db.vouchers.filter(
    (v) => (!from || (v.posted || v.date) >= from) && (!to || (v.posted || v.date) <= to),
  )
  const expenses = -sum(
    period.filter((v) => v.source === 'Expense' && v.status === 'Posted'),
    (v) => v.change,
  )
  const rows = period
    .filter(
      (v) =>
        (filter === 'All' || v.status === filter || v.kind === filter) &&
        (!category || v.category === category),
    )
    .sort(
      (a, b) =>
        (b.posted || b.date).localeCompare(a.posted || a.date) ||
        (b.order || +b.id.slice(3)) - (a.order || +a.id.slice(3)),
    )
  const open = (v) => show('Voucher ' + v.id, <Slip id={v.id} />)
  return (
    <Page
      title="Petty cash"
      note={cfg.name + ' · Custodian · ' + cfg.custodian}
      actions={
        permit(user, 'pettySettings') && (
          <button className="btn" onClick={() => show('Petty cash settings', <PolicyForm />, true)}>
            <Settings2 />
            Fund settings
          </button>
        )
      }
    >
      <section className="float-panel stack">
        <div className="between wrap">
          <div>
            <small>Cash on hand</small>
            <h2>{money(balance)}</h2>
          </div>
          <strong>{!cfg.active ? 'Posting paused' : balance <= cfg.low ? 'Low cash' : 'Within limit'}</strong>
        </div>
        <progress max={cfg.limit} value={balance} aria-label="Available petty cash" />
        <div className="between wrap">
          <small>Limit {money(cfg.limit)}</small>
          <small>Room to top up {money(cfg.limit - balance)}</small>
        </div>
        <div className="row wrap noprint">
          {Object.keys(labels).map(
            (kind) =>
              mayPostPetty(user, cfg, kind) && (
                <button
                  key={kind}
                  className={'btn ' + (kind === 'Expense' ? 'gold' : '')}
                  disabled={kind === 'Top-up' ? balance >= cfg.limit : kind !== 'Count' && !balance}
                  onClick={() => show(labels[kind], <VoucherForm kind={kind} expected={balance} />)}
                >
                  {kind === 'Expense' ? <Plus /> : kind === 'Top-up' ? <Wallet /> : null}
                  {labels[kind]}
                </button>
              ),
          )}
        </div>
        {cfg.active && !balance && (
          <small>
            {mayPostPetty(user, cfg, 'Top-up')
              ? 'Top up the fund before recording expenses.'
              : 'A manager must top up the fund first.'}
          </small>
        )}
      </section>
      <div className="three">
        <div className="panel">
          <small>Expenses · selected dates</small>
          <h2>{money(expenses)}</h2>
        </div>
        <div className="panel">
          <small>Pending review · {pending.length}</small>
          <h2>{money(sum(pending, (v) => v.amount))}</h2>
        </div>
        <div className="panel">
          <small>Latest count difference {lastCount?.date}</small>
          <h2 className={lastCount?.variance ? 'error' : ''}>
            {lastCount ? money(lastCount.variance) : 'No count yet'}
          </h2>
        </div>
      </div>
      {pending.length > 0 && (
        <div className="panel stack">
          <h2>Pending approval</h2>
          {pending.map((v) => (
            <div className="between wrap" key={v.id}>
              <div>
                <strong>
                  {v.id} · {v.payee}
                </strong>
                <small>
                  {v.date} · {v.note}
                </small>
              </div>
              <div className="row">
                <b>{money(v.amount)}</b>
                <button className="btn sm" onClick={() => open(v)}>
                  {permit(user, 'pettyReview') ? 'Review' : 'View'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="between wrap">
        <h2>Voucher register</h2>
        <small>Posted date or request date · open a voucher for details and printing</small>
      </div>
      <div className="panel row wrap st-filters">
        <Field type="date" title="From" max={to} value={from} onChange={(e) => start(e.target.value)} />
        <Field type="date" title="To" min={from} value={to} onChange={(e) => end(e.target.value)} />
        <Field
          title="Voucher type or status"
          value={filter}
          onChange={(e) => set(e.target.value)}
          options={[
            'All',
            'Expense',
            'Top-up',
            'Return',
            'Count',
            'Reversal',
            'Posted',
            'Pending',
            'Rejected',
          ]}
        />
        <Field
          title="Expense category"
          options={[
            ['', 'All categories'],
            ...new Set([...cfg.categories, ...db.vouchers.map((v) => v.category).filter(Boolean)]),
          ]}
          value={category}
          onChange={(e) => pick(e.target.value)}
        />
      </div>
      {from && to && from > to ? (
        <p className="error">Choose a valid date range.</p>
      ) : (
        <Grid
          rows={rows}
          filename="Petty cash register"
          cols={[
            'Date',
            'Voucher',
            'Activity',
            'Details',
            'Status',
            'Cash in',
            'Cash out',
            'Balance',
            'Operator',
            'Receipt',
          ]}
          draw={(v) => [
            v.posted || v.date,
            <button className="link" onClick={() => open(v)}>
              {v.id}
            </button>,
            <>
              {v.kind}
              <small>{v.category || v.reverses}</small>
            </>,
            <span className="st-items">
              {v.note}
              <small>{v.payee}</small>
              {v.kind === 'Count' && (
                <small>
                  Counted {money(v.amount)} · Difference {money(v.variance)}
                </small>
              )}
            </span>,
            <>
              <Badge>{v.status}</Badge>
              <small>{v.reversedBy && 'Reversed · ' + v.reversedBy}</small>
            </>,
            v.status === 'Posted' && v.change > 0 ? money(v.change) : '—',
            v.status === 'Posted' && v.change < 0 ? money(-v.change) : '—',
            v.balance != null ? money(v.balance) : '—',
            v.user,
            v.receipt || '—',
          ]}
          csv={(v) => [
            v.posted || v.date,
            v.id,
            v.kind,
            [
              v.category,
              v.payee,
              v.note,
              v.reason,
              v.reverses,
              v.reversedBy,
              'Amount ' + v.amount,
              v.kind === 'Count' && 'Difference ' + v.variance,
            ]
              .filter(Boolean)
              .join(' · '),
            v.status,
            v.status === 'Posted' ? Math.max(0, v.change) : 0,
            v.status === 'Posted' ? Math.max(0, -v.change) : 0,
            v.balance,
            v.user,
            v.receipt,
          ]}
        />
      )}
    </Page>
  )
}
