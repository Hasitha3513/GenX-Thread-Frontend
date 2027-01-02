import { useState } from 'react'
import { z } from 'zod'
import {
  allowed,
  amount,
  display,
  Facts,
  finance,
  List,
  list,
  Month,
  NumberField,
  Reload,
  rows,
  Submit,
  text,
  today,
  useView,
  type Props,
  type Row,
} from './common'

function Agents({ session, value, change }: { value: string; change: (id: string) => void } & Props) {
  return (
    <label className="field">
      Delivery agent
      <select name="agent" required value={value} onChange={(e) => change(e.target.value)}>
        <option value="">Choose an agent</option>
        {session.workflows?.agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name} · {agent.id.slice(0, 8)}
          </option>
        ))}
      </select>
    </label>
  )
}
function Assignment({ session, item, saved }: Props & { item: Row; saved: () => void }) {
  const [agent, choose] = useState('')
  return (
    <Submit
      session={session}
      title={item.version ? 'Reassign delivery' : 'Assign delivery'}
      path={finance + 'assign'}
      done={saved}
      body={(form) => ({
        id: String(item.id),
        version: Number(item.version),
        agent,
        area: text(form, 'area'),
        capacity: amount(form, 'capacity'),
      })}
    >
      <Agents session={session} value={agent} change={choose} />
      <label className="field">
        Area
        <input required name="area" defaultValue={String(item.area ?? '')} maxLength={140} />
      </label>
      <NumberField
        label="Vehicle capacity (units)"
        name="capacity"
        min={1}
        max={9999}
        value={Number(item.capacity) || 1}
      />
    </Submit>
  )
}
function Stop({ item, session, saved }: { item: Row; saved: () => void } & Props) {
  const { state, status } = item
  const [action, set] = useState('')
  const actions: Record<string, string> = {}
  if (allowed(session, 'runStop') && item.agent === session.user.id) {
    if (state === 'Assigned') actions.accept = 'Accept stop'
    if (state === 'Accepted' && status === 'placed') actions.prepare = 'Prepare order'
    if ((state === 'Accepted' || state === 'Failed') && ['ready', 'invoiced'].includes(String(status)))
      actions.dispatch = 'Dispatch'
    if (state === 'En route') {
      actions.failDelivery = 'Record failed delivery'
      if (!Number(item.pending)) {
        actions.partial = 'Record partial delivery'
        actions.deliver = 'Confirm delivery'
      }
    }
  }
  const lines = rows.parse(item.lines ?? [])
  const remaining = lines.reduce((n, line) => n + Number(line.remaining), 0)
  const [sku, pick] = useState('')
  const current = lines.find((line) => line.sku === sku)
  return (
    <section className="panel stack">
      <Facts data={item} />
      {(item.version === 0 || ['Assigned', 'Accepted', 'Failed'].includes(String(state))) &&
        allowed(session, 'assignAgent') && <Assignment session={session} item={item} saved={saved} />}
      {Object.keys(actions).length > 0 && (
        <>
          <label className="field">
            Next action
            <select value={action} onChange={(e) => set(e.target.value)}>
              <option value="">Choose action</option>
              {Object.entries(actions).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {action && actions[action] && (
            <Submit
              key={action}
              session={session}
              title={actions[action]}
              done={saved}
              path={finance + action}
              body={(form) => {
                const base = { id: String(item.id), version: Number(item.version) }
                if (action === 'failDelivery') return { ...base, reason: text(form, 'reason') }
                if (action === 'partial')
                  return { ...base, sku, qty: amount(form, 'qty'), signature: text(form, 'signature') }
                if (action === 'deliver')
                  return { ...base, collected: amount(form, 'collected'), signature: text(form, 'signature') }
                return base
              }}
            >
              {action === 'failDelivery' && (
                <label className="field">
                  Reason
                  <input required name="reason" maxLength={140} />
                </label>
              )}
              {action === 'partial' && (
                <>
                  <label className="field">
                    SKU
                    <select value={sku} required onChange={(e) => pick(e.target.value)}>
                      <option value="">Choose a line</option>
                      {lines
                        .filter((line) => Number(line.remaining) > 0)
                        .map((line) => (
                          <option key={String(line.sku)} value={String(line.sku)}>
                            {String(line.sku)} · {String(line.remaining)} remaining
                          </option>
                        ))}
                    </select>
                  </label>
                  <NumberField
                    label="Quantity"
                    name="qty"
                    min={1}
                    max={Math.min(remaining - 1, Number(item.capacity), Number(current?.remaining ?? 0))}
                  />
                </>
              )}
              {action === 'deliver' && (
                <>
                  <p>
                    Outstanding LKR {display(item.outstanding)} · {display(item.method)}
                  </p>
                  <NumberField label="Cash collected (LKR)" name="collected" />
                </>
              )}
              {(action === 'deliver' || action === 'partial') && (
                <label className="field">
                  Recipient signature reference
                  <input name="signature" required minLength={3} maxLength={160} />
                </label>
              )}
            </Submit>
          )}
        </>
      )}
    </section>
  )
}
const settlement = list.extend({ payouts: rows })
function Settlement({ session }: Props) {
  const [day, choose] = useState(today(session))
  const [selected, select] = useState<Row>()
  const { data, status, refresh } = useView(
    session,
    day ? finance + 'settlements?day=' + day : '',
    settlement,
  )
  return (
    <>
      <label className="field">
        Handover date
        <input
          type="date"
          value={day}
          max={today(session)}
          onChange={(e) => {
            select(undefined)
            choose(e.target.value)
          }}
        />
      </label>
      {status}
      {data && (
        <>
          <h2>Cash collections</h2>
          <List
            items={data.items}
            action={(r) =>
              !r.remitted && allowed(session, 'agentBooks') ? (
                <button className="btn" onClick={() => select(r)}>
                  Count cash
                </button>
              ) : (
                '—'
              )
            }
          />
          {selected && (
            <Submit
              key={String(selected.id)}
              session={session}
              title="Confirm cash handover"
              path={finance + 'remit'}
              done={() => {
                select(undefined)
                refresh()
              }}
              body={(f) => ({
                id: String(selected.id),
                version: Number(selected.version),
                amount: amount(f, 'amount'),
              })}
            >
              <p>
                Order {String(selected.id)} · Expected LKR {String(selected.amount)}
              </p>
              <NumberField name="amount" label="Cash counted (LKR)" min={1} />
            </Submit>
          )}
          <h2>Commission payments</h2>
          <List items={data.payouts} />
        </>
      )}
    </>
  )
}

const earnings = z.looseObject({
  items: rows,
  target: z.number(),
  bonus: z.number(),
  rateBps: z.number(),
  balance: z.number(),
  version: z.number(),
  paid: z.number(),
})
function Earnings({ session }: Props) {
  const [month, change] = useState(today(session).slice(0, 7))
  const self = session.user.role === 'Agent'
  const [agent, pick] = useState(self ? session.user.id : '')
  const { data, status, refresh } = useView(
    session,
    agent ? finance + 'earnings?' + new URLSearchParams({ month, agent }) : '',
    earnings,
  )
  const { items, ...details } = data ?? { items: [] }
  const edit = allowed(session, 'agentBooks') && !self
  return (
    <>
      <div className="row wrap">
        <Month value={month} change={change} />
        {!self && <Agents session={session} value={agent} change={pick} />}
        <Reload refresh={refresh} />
      </div>
      {status}
      {data && (
        <section key={agent + month}>
          <Facts data={details} />
          <List items={items} />
          {edit && !data.paid && (
            <Submit
              session={session}
              title="Save agent plan"
              path={finance + 'agentPlan'}
              done={refresh}
              body={(form) => ({
                agent,
                month,
                version: data.version,
                target: amount(form, 'target'),
                rateBps: amount(form, 'rateBps'),
                bonus: amount(form, 'bonus'),
              })}
            >
              <NumberField name="target" label="Sales target (LKR)" min={1} value={data.target} />
              <NumberField
                name="rateBps"
                label="Commission (basis points)"
                max={10000}
                value={data.rateBps}
              />
              <NumberField name="bonus" label="Performance bonus (LKR)" value={data.bonus} />
            </Submit>
          )}
          {edit && data.balance > 0 && month <= today(session).slice(0, 7) && (
            <Submit
              session={session}
              path={finance + 'agentPayout'}
              title={'Pay agent · LKR ' + data.balance.toLocaleString()}
              body={() => ({ agent, month, amount: data.balance })}
              done={refresh}
            />
          )}
        </section>
      )}
    </>
  )
}

function Routes({ session, view }: Props & { view: string }) {
  const [selected, select] = useState<Row>()
  const [id, lookup] = useState('')
  const [notice, notify] = useState('')
  const history = view === 'deliveryHistory'
  const path = history
    ? id
      ? finance + view + '?id=' + encodeURIComponent(id)
      : ''
    : view === 'stops' && session.user.role === 'Agent'
      ? 'v1/me/stops'
      : finance + view
  const { data, status, refresh } = useView(session, path, list)
  return (
    <>
      {history && (
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault()
            lookup(text(new FormData(e.currentTarget), 'id'))
            refresh()
          }}
        >
          <label className="field">
            Order ID
            <input name="id" required pattern="[a-f0-9-]{36}" />
          </label>
          <button className="btn">Show history</button>
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
      {status}
      {data && (
        <>
          <Reload
            refresh={() => {
              select(undefined)
              refresh()
            }}
          />
          {selected && (
            <Stop
              session={session}
              key={String(selected.id) + String(selected.version)}
              item={selected}
              saved={() => {
                notify('Delivery updated.')
                select(undefined)
                refresh()
              }}
            />
          )}
          <List
            items={data.items}
            more={data.more}
            action={
              history
                ? undefined
                : (r) => (
                    <button
                      className="btn"
                      onClick={() => {
                        notify('')
                        select(r)
                      }}
                    >
                      Open
                    </button>
                  )
            }
          />
        </>
      )}
    </>
  )
}
export default function Delivery({ session }: Props) {
  const tabs: Record<string, string> = {}
  if (session.actions.includes('assignAgent')) tabs.dispatchQueue = 'Dispatch queue'
  if (session.actions.includes('viewStops')) tabs.stops = 'Stops'
  if (session.actions.includes('assignAgent')) tabs.deliveryHistory = 'Delivery history'
  if (session.actions.includes('agentBooks')) tabs.settlements = 'Cash handovers'
  if (
    (session.actions.includes('agentBooks') || session.user.role === 'Agent') &&
    session.actions.includes('viewStops')
  )
    tabs.earnings = 'Earnings'
  const [active, set] = useState(Object.keys(tabs)[0])
  return (
    <div className="stack">
      <h1>Delivery</h1>
      <div className="row wrap">
        {Object.entries(tabs).map(([path, label]) => (
          <button className={'btn ' + (path === active ? 'gold' : '')} key={path} onClick={() => set(path)}>
            {label}
          </button>
        ))}
      </div>
      {active === 'settlements' ? (
        <Settlement session={session} />
      ) : active === 'earnings' ? (
        <Earnings session={session} />
      ) : active ? (
        <Routes key={active} session={session} view={active} />
      ) : null}
    </div>
  )
}
