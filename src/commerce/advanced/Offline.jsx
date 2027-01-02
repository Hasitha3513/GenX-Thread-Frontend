import { readOutbox } from '../../services/storage/outbox'
import { save as download } from '../../services/storage/download'
import { device } from '../../services/storage/browser.js'
import React, { useState, useEffect } from 'react'
import { useApp, Field, Form } from '../context'
import { money } from '../domain'
import { collectAtDoor } from '../orders'
import { conflict, queued } from './offline'
export function Offline() {
  const { db, user } = useApp()
  const storage = 'hmtp:handover:' + (db.branchId || 'HQ') + ':' + user.id
  const branch = db.branchId || 'HQ'
  const [initial, update] = useState(() => readOutbox(storage, branch, user.id))
  useEffect(() => {
    const refresh = (event) => {
      if (event.key === storage) update(readOutbox(storage, branch, user.id))
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [storage, branch, user.id])
  if (!initial.rows)
    return (
      <section className="panel stack" role="alert">
        <h2>Delivery outbox unavailable</h2>
        <p>Sync is paused. Check the saved receipts for this branch before continuing.</p>
        {initial.raw !== null && (
          <button className="btn" onClick={() => download(initial.raw, 'HMTP-outbox.json')}>
            Export original outbox
          </button>
        )}
      </section>
    )
  return <DeliveryQueue storage={storage} queue={initial} set={update} />
}
function DeliveryQueue({ storage, queue, set }) {
  const { db, user, run, notify, show, close } = useApp()
  const { rows: items, raw } = queue
  const [connected, online] = useState(() => typeof navigator !== 'undefined' && navigator.onLine !== false)
  function save(rows) {
    try {
      // A lock wait can outlive the queue snapshot used to start this sync.
      if (device.read(storage) !== raw) {
        notify('Delivery outbox changed. Reload before editing.', true)
        return false
      }
      const next = JSON.stringify(rows)
      device.write(storage, next)
      set({ rows, raw: next })
      return true
    } catch {
      notify('Storage unavailable. Receipt not saved.', true)
      return false
    }
  }
  const open = db.docs.filter(
    (d) => d.agent === user.id && d.route === 'On road' && !items.some((a) => a.id === d.id),
  )
  async function sync(a) {
    const reason = conflict(db, user, a)
    if (reason === 'Already synced') return save(items.filter((x) => x !== a))
    if (!connected || reason) return
    const current = () => device.read(storage) === raw
    if (await run(a, 'Delivery posted once', undefined, undefined, current))
      save(items.filter((x) => x !== a))
    else save(items.map((x) => (x === a ? { ...x, review: true } : x)))
  }
  useEffect(() => {
    const on = () => online(true),
      off = () => online(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  useEffect(() => {
    if (!connected) return
    const next = items.find((a) => !a.review && !conflict(db, user, a))
    if (next) {
      const t = setTimeout(() => sync(next), 600)
      return () => clearTimeout(t)
    }
  }, [connected, items, db])
  function form(d) {
    show(
      'Save delivery locally',
      <Form
        button="Queue receipt"
        submit={(data) => {
          const row = queued(db, user, d, data, crypto.randomUUID())
          if (save([...items, row])) {
            close()
            notify('Receipt queued in this browser')
          }
        }}
      >
        <p>
          {d.id} · Expected {money(collectAtDoor(d))}
        </p>
        <Field title="Received by / proof" name="note" required />
        <Field title="Cash collected" type="number" min="0" name="collected" required />
        {d.confirmation === 'OTP' && <Field title="Customer code" name="code" required />}
        {d.confirmation === 'Signature' && (
          <Field title="Recipient signature (demo)" name="signature" required />
        )}
      </Form>,
    )
  }
  return (
    <section className="panel stack">
      <div className="between">
        <h2>Delivery outbox · {items.length}</h2>
        <button className="btn" onClick={() => online(!connected && navigator.onLine !== false)}>
          {connected ? 'Pause sync' : 'Resume sync'}
        </button>
      </div>
      <small>
        {connected
          ? 'Online · Queued receipts sync automatically.'
          : 'Paused · Keep this page open. Demo receipts stay on this device.'}
      </small>
      {open.map((d) => (
        <button key={d.id} className="btn" onClick={() => form(d)}>
          Queue proof · {d.id}
        </button>
      ))}
      {items.map((a) => (
        <div className="row wrap" key={a.requestId}>
          <b>
            {a.id} · {money(a.collected)}
          </b>
          <span>{conflict(db, user, a) || (a.review ? 'Review proof or payment' : 'Queued')}</span>
          <button className="btn" disabled={!connected} onClick={() => sync(a)}>
            Sync
          </button>
          <button
            className="btn"
            onClick={() =>
              show(
                'Discard local receipt',
                <Form
                  button="Discard"
                  submit={() => {
                    if (save(items.filter((x) => x !== a))) close()
                  }}
                >
                  <p>Remove the queued proof and cash record for {a.id}?</p>
                </Form>,
              )
            }
          >
            Discard
          </button>
        </div>
      ))}
    </section>
  )
}
