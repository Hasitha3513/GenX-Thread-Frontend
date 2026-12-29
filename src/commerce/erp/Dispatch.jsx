import { Offline } from '../advanced/Offline'
import { remaining } from '../advanced/trade'
import { Trips } from '../advanced/Trade'
import { Performance } from './Performance'
import { awaitingTransfer, collectAtDoor } from '../orders.js'
import React, { useState } from 'react'
import { Truck, MapPin, Plus, Phone, LogOut } from 'lucide-react'
import { useApp, Field, Form, Empty, Badge, Logo, signOut, SearchBox } from '../context'
import { money, openBalance, areas, assigned, permit } from '../domain'
import { Page } from './Operations'
import { showDoc } from '../Documents'

function Assign({ order }) {
  const { db, run } = useApp()
  const [area, choose] = useState(areas(db).includes(order.area) ? order.area : 'Other')
  const team = db.agents.filter((x) => x.active && (area === 'Other' || x.areas.includes(area)))
  return (
    <Form
      button="Assign order"
      disabled={!team.length}
      submit={(data) => run({ ...data, type: 'assign', id: order.id }, 'Dispatch updated')}
    >
      <p>
        {order.name} · {order.address}
      </p>
      <Field
        title="Delivery area"
        name="area"
        value={area}
        onChange={(e) => choose(e.target.value)}
        options={[...areas(db), 'Other']}
      />
      <Field
        title="Delivery agent"
        key={area}
        name="agent"
        required
        defaultValue={order.agent}
        options={team.map((x) => [x.id, x.name])}
      />
    </Form>
  )
}
function AgentForm({ agent }) {
  const { run } = useApp()
  return (
    <Form
      button="Save agent"
      submit={(data) => run({ ...data, type: 'agent', id: agent?.id, active: !!data.active }, 'Agent saved')}
    >
      <Field name="name" title="Full name" required defaultValue={agent?.name} />
      <Field name="phone" title="Phone" required defaultValue={agent?.phone} />
      <Field
        name="areas"
        title="Service areas, separated by commas"
        required
        defaultValue={agent?.areas.join(', ')}
      />
      <label>
        <input type="checkbox" name="active" defaultChecked={agent?.active ?? true} /> Active for assignments
      </label>
      <small>
        New orders go to the first active agent covering the area. The sales desk can reassign before
        dispatch.
      </small>
    </Form>
  )
}
export function Team() {
  const { db, show, user } = useApp()
  return (
    <div className="stack">
      <div className="between wrap">
        <h2>Area agents</h2>
        {permit(user, 'agent') && (
          <button className="btn" onClick={() => show('Add agent', <AgentForm />)}>
            <Plus />
            Add agent
          </button>
        )}
      </div>
      <div className="three">
        {db.agents.map((a) => (
          <article className="panel stack" key={a.id}>
            <div className="between wrap">
              <strong>{a.name}</strong>
              <Badge>{a.active ? 'Active' : 'Inactive'}</Badge>
            </div>
            <div>
              <p>{a.areas.join(' · ')}</p>
              <small>
                {a.phone} · Login {a.id}
              </small>
            </div>
            <div className="between">
              <small>
                {assigned(db).filter((d) => d.agent === a.id && d.status !== 'Completed').length} open
              </small>
              {permit(user, 'agent') && (
                <button className="link" onClick={() => show('Edit agent', <AgentForm agent={a} />)}>
                  Edit agent
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
function Handover({ order, step }) {
  const { run } = useApp()
  const deliver = step === 'Deliver',
    due = collectAtDoor(order)
  return (
    <Form
      button={deliver ? 'Confirm delivery' : step === 'Part' ? 'Save part delivery' : 'Record attempt'}
      submit={(data) => run({ ...data, type: 'route', id: order.id, step }, 'Delivery updated')}
    >
      <h3>
        {order.id} · {order.name}
      </h3>
      {step === 'Part' && (
        <>
          <Field
            name="sku"
            title="Line"
            options={order.lines
              .filter((l) => remaining(order, l) > 0)
              .map((l) => [l.id, l.label + ' · ' + remaining(order, l) + ' left'])}
          />
          <Field required name="qty" title="Units delivered now" type="number" min="1" />
          <p>Collect the balance only on the final delivery.</p>
        </>
      )}
      {step !== 'Fail' && order.confirmation === 'OTP' && (
        <Field title="Customer code" name="code" required />
      )}
      {step !== 'Fail' && order.confirmation === 'Signature' && (
        <Field title="Recipient signature (typed demo)" name="signature" required />
      )}
      {deliver && (
        <>
          <p>
            {order.dueDate
              ? 'Approved credit · Due ' + order.dueDate
              : awaitingTransfer(order)
                ? 'Awaiting transfer verification'
                : 'Collect ' + money(due) + ' in cash.'}
          </p>
          <Field
            title="Cash collected (LKR)"
            type="number"
            name="collected"
            required
            min="0"
            max={due}
            defaultValue={due ? undefined : 0}
          />
        </>
      )}
      <Field
        name="note"
        required
        title={step !== 'Fail' ? 'Received by / proof reference' : 'Reason for failed delivery'}
      />
    </Form>
  )
}
function Stop({ d }) {
  const { db, user, show, run } = useApp()
  const rep = db.agents.find((x) => x.id === d.agent)
  const field = user.role === 'Agent',
    road = d.route === 'On road',
    done = d.status === 'Completed'
  const step = road
    ? 'Deliver'
    : d.status === 'Placed'
      ? 'Accept'
      : d.status === 'Confirmed'
        ? 'Prepare'
        : 'Dispatch'
  return (
    <article className="panel stack">
      <div className="between wrap">
        <div className="row wrap">
          <b>{d.id}</b>
          <Badge>{d.status}</Badge>
          <Badge>{d.route || 'Unassigned'}</Badge>
        </div>
        <small>
          {d.date} · {rep?.name || 'Assign an agent'}
        </small>
      </div>
      <div className="two">
        <div>
          <h3>
            {d.stop ? 'Stop ' + d.stop + ' · ' : ''}
            {d.name} · {d.area || 'Other'}
          </h3>
          <p>{d.address}</p>
          <a className="link" href={'tel:' + d.phone}>
            <Phone />
            {d.phone}
          </a>
        </div>
        <div>
          {d.lines.map((l) => (
            <p key={l.id}>
              {l.qty} × {l.label}
            </p>
          ))}
          <strong>
            {money(d.total)} ·{' '}
            {awaitingTransfer(d)
              ? 'Waiting for bank verification'
              : d.dueDate && openBalance(d)
                ? 'Credit due ' + d.dueDate
                : openBalance(d)
                  ? money(openBalance(d)) + ' due'
                  : 'Paid'}
          </strong>
        </div>
      </div>
      <Trips d={d} />
      {d.route === 'Failed' && <p className="hint">{d.failure}</p>}
      {!!d.trail?.length && (
        <details>
          <summary>Delivery history</summary>
          {d.trail.map((t, i) => (
            <p key={i}>
              {t.day} · {t.event} · {t.by} {t.note}
            </p>
          ))}
        </details>
      )}
      <div className="row wrap">
        {!field && (
          <button className="btn" onClick={() => showDoc(show, d.id)}>
            Invoice
          </button>
        )}
        {!done && !field && !road && (
          <button className="btn" onClick={() => show('Assign delivery', <Assign order={d} />)}>
            <MapPin />
            {rep ? 'Reassign' : 'Assign agent'}
          </button>
        )}
        {road && d.lines.reduce((n, l) => n + remaining(d, l), 0) > 1 && (
          <button
            className="btn"
            disabled={awaitingTransfer(d)}
            onClick={() => show('Part delivery', <Handover order={d} step="Part" />)}
          >
            Part delivery
          </button>
        )}
        {road && (
          <button className="btn" onClick={() => show('Failed delivery', <Handover order={d} step="Fail" />)}>
            Failed attempt
          </button>
        )}
        {rep && !done && (
          <button
            className="btn gold"
            disabled={road && awaitingTransfer(d)}
            onClick={() =>
              road
                ? show('Handover', <Handover order={d} step={step} />)
                : run({ type: 'route', step, id: d.id }, 'Delivery updated')
            }
          >
            <Truck />
            {
              {
                Accept: 'Accept order',
                Prepare: 'Mark ready',
                Dispatch: 'Start delivery',
                Deliver: 'Complete delivery',
              }[step]
            }
          </button>
        )}
      </div>
    </article>
  )
}
export function Dispatch() {
  const { db, user } = useApp()
  const [filter, set] = useState('Open'),
    [area, select] = useState(''),
    [q, search] = useState('')
  const field = user.role === 'Agent'
  const list = assigned(db).filter((d) => !field || d.agent === user.id)
  list.sort((a, b) => (a.stop || Infinity) - (b.stop || Infinity))
  const rows = list.filter(
    (d) =>
      (!area || d.area === area) &&
      (filter === 'All' ||
        (filter === 'Open'
          ? d.status !== 'Completed'
          : filter === 'Completed'
            ? d.status === filter
            : (d.route || 'Unassigned') === filter)) &&
      [d.id, d.name, d.phone, d.address, db.agents.find((x) => x.id === d.agent)?.name]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  return (
    <Page
      title={field ? 'My deliveries' : 'Area deliveries'}
      note={
        field
          ? 'Accept orders, confirm preparation and record each handover.'
          : 'Route orders by service area and track cash on delivery.'
      }
    >
      <div className="row wrap">
        <SearchBox value={q} onChange={search} placeholder="Order, customer or agent" />
        <select aria-label="Service area" value={area} onChange={(e) => select(e.target.value)}>
          <option value="">All areas</option>
          {[...new Set(list.map((d) => d.area).filter(Boolean))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Delivery stage" value={filter} onChange={(e) => set(e.target.value)}>
          {['Open', 'Unassigned', 'Assigned', 'On road', 'Failed', 'Completed', 'All'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <small>{rows.length} orders</small>
      </div>
      {rows.map((d) => (
        <Stop key={d.id} d={d} />
      ))}
      {!rows.length && <Empty>No matching deliveries</Empty>}
      {!field && <Team />}
    </Page>
  )
}
export function AgentPortal() {
  const { db, user } = useApp()
  const agent = db.agents.find((x) => x.id === user.id && x.active)
  return (
    <div className="erp">
      <header className="agent-top">
        <Logo />
        <span>{agent?.name} · Delivery desk</span>
        <button className="btn sm" onClick={signOut}>
          <LogOut /> Sign out
        </button>
      </header>
      <main className="agent-main stack">
        {agent ? (
          <>
            <Offline key={db.branchId || 'HQ'} />
            <Performance />
            <Dispatch />
          </>
        ) : (
          <Empty>Agent inactive</Empty>
        )}
      </main>
    </div>
  )
}
