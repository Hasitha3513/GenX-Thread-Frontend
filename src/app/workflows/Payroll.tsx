import { useState } from 'react'
import { z } from 'zod'
import {
  allowed,
  branch,
  finance,
  list,
  rows,
  record,
  useView,
  today,
  Submit,
  Note,
  Month,
  List,
  Facts,
  Reload,
  text,
  amount,
  NumberField,
  type Props,
} from './common'

const candidates = z.object({
  items: z.array(
    z.object({
      employee: z.uuid(),
      code: z.string(),
      name: z.string(),
      eligible: z.boolean(),
      net: z.number().optional(),
      reason: z.string().nullable().optional(),
    }),
  ),
})
const run = z.looseObject({
  id: z.uuid(),
  period: z.string(),
  version: z.int(),
  status: z.string(),
  prepared: z.string(),
  reviewer: z.string().nullable(),
  net: z.number(),
  cost: z.number(),
  lines: rows,
})
const dues = z.object({ items: rows, payments: z.array(z.uuid()), amount: z.number(), more: z.boolean() })
function Bank() {
  return (
    <>
      <label className="field">
        Payment method
        <select required name="method">
          {['Cash', 'Bank transfer', 'Cheque'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Payment reference
        <input name="reference" required minLength={2} maxLength={81} />
      </label>
    </>
  )
}
function bank(form: FormData) {
  return { method: text(form, 'method'), reference: text(form, 'reference') }
}

type Period = Props & { period: string }
function Eligibility({ session, period, onSaved }: Period & { onSaved: () => void }) {
  const [selected, choose] = useState<string[]>([])
  const { status, data, refresh } = useView(
    session,
    branch(session) + 'payroll/eligibility?period=' + period,
    candidates,
  )
  const employees = data?.items.filter((x) => x.eligible && selected.includes(x.employee)) ?? []
  return (
    <section>
      <h2>Eligibility</h2>
      {status}
      {data && (
        <>
          <Reload
            refresh={() => {
              choose([])
              refresh()
            }}
          />
          <List
            items={data.items}
            action={(item) => {
              const id = String(item.employee)
              return (
                <input
                  type="checkbox"
                  aria-label={'Include ' + item.code}
                  disabled={
                    !item.eligible ||
                    !allowed(session, 'preparePayroll') ||
                    (!selected.includes(id) && selected.length >= 100)
                  }
                  checked={selected.includes(id)}
                  onChange={(e) =>
                    choose(e.target.checked ? [...selected, id] : selected.filter((x) => x !== id))
                  }
                />
              )
            }}
          />
          {allowed(session, 'preparePayroll') && employees.length > 0 && (
            <Submit
              session={session}
              title="Prepare payroll"
              path={branch(session) + 'payroll/runs'}
              body={(form) => ({
                period,
                employees: employees.map((x) => x.employee),
                confirm: true,
                note: text(form, 'note'),
              })}
              done={onSaved}
            >
              <p>
                {period} · {employees.length} selected · Net LKR{' '}
                {employees.reduce((n, x) => n + Number(x.net), 0).toLocaleString()}
              </p>
              <Note />
            </Submit>
          )}
        </>
      )}
    </section>
  )
}

function Detail({ session, id, done }: Props & { id: string; done: () => void }) {
  const path = branch(session) + 'payroll/runs/' + id
  const { data, status, refresh } = useView(session, path, run)
  if (!data) return status
  const { lines, ...summary } = data
  return (
    <section>
      <h2>Run details</h2>
      <Reload refresh={refresh} />
      <Facts data={summary} />
      <List items={lines} />
      {data.status === 'Pending' &&
        allowed(session, 'approvePayroll') &&
        (data.prepared === session.user.id ? (
          <p>Another reviewer must decide this run.</p>
        ) : (
          <Submit
            session={session}
            path={path + '/review'}
            title="Record review"
            body={(f) => ({ version: data.version, decision: text(f, 'decision'), note: text(f, 'note') })}
            done={done}
          >
            <label className="field">
              Decision
              <select required name="decision" defaultValue="">
                <option value="" disabled>
                  Select decision
                </option>
                <option>Approved</option>
                <option>Rejected</option>
              </select>
            </label>
            <Note />
          </Submit>
        ))}
      {data.status === 'Approved' &&
        allowed(session, 'paySalaries') &&
        (data.reviewer === session.user.id ? (
          <p>Another payer must release salaries.</p>
        ) : (
          <Submit
            session={session}
            path={path + '/pay'}
            title={'Pay net salaries · LKR ' + data.net.toLocaleString()}
            body={(f) => ({ version: data.version, expectedNet: data.net, ...bank(f) })}
            done={done}
          >
            <Bank />
          </Submit>
        ))}
    </section>
  )
}
function Liabilities({ session, period }: Period) {
  const [fund, select] = useState('EPF')
  const { status, data, refresh } = useView(
    session,
    finance + 'liabilities?' + new URLSearchParams({ period, fund }),
    dues,
  )
  return (
    <section>
      <h2>Statutory payments and deductions</h2>
      <div className="row wrap">
        <label className="field">
          Fund
          <select onChange={(e) => select(e.target.value)} value={fund}>
            {['EPF', 'ETF', 'APIT', 'Other deductions'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Reload refresh={refresh} />
      </div>
      {status}
      {data && (
        <>
          <List items={data.items} />
          {data.more && <p>More amounts are due. Review the next batch after this payment.</p>}
          {data.amount > 0 && allowed(session, 'paySalaries') && (
            <Submit
              key={fund}
              session={session}
              path={finance + 'remitPayroll'}
              title={'Remit ' + fund + ' · LKR ' + data.amount.toLocaleString()}
              body={(f) => ({
                period,
                fund,
                payments: data.payments,
                amount: data.amount,
                note: text(f, 'note'),
                ...bank(f),
              })}
              done={refresh}
            >
              <Bank />
              <Note />
            </Submit>
          )}
        </>
      )}
    </section>
  )
}
function Payslips({ session }: Props) {
  const [id, select] = useState('')
  const slips = useView(session, 'v1/me/payslips', list)
  const slip = useView(session, id ? 'v1/me/payslips/' + id : '', record)
  return (
    <section>
      <h2>My payslips</h2>
      {slips.status}
      {slips.data && (
        <List
          items={slips.data.items}
          action={(r) => (
            <button className="btn" onClick={() => select(String(r.id))}>
              View payslip
            </button>
          )}
        />
      )}
      {slip.status}
      {slip.data && (
        <>
          <Facts data={slip.data} />
          <button className="btn" onClick={() => select('')}>
            Close
          </button>
        </>
      )}
    </section>
  )
}
const policies = list.extend({ rates: record })
function Policy({ session, period }: Period) {
  const { data, status, refresh } = useView(session, finance + 'payPolicies?period=' + period, policies)
  return (
    <section className="stack">
      <h2>Rates and rules</h2>
      {status}
      {data && (
        <>
          <Facts data={data.rates} />
          <List items={data.items} />
          {allowed(session, 'payRules') && (
            <Submit
              session={session}
              path={finance + 'savePayPolicy'}
              title={'Set payroll policy from ' + period}
              done={refresh}
              body={(f) => ({
                from: period,
                employeeEPF: amount(f, 'employeeEPF'),
                companyEPF: amount(f, 'companyEPF'),
                etf: amount(f, 'etf'),
                divisor: amount(f, 'divisor'),
                proration: text(f, 'proration'),
                annual: amount(f, 'annual'),
                casual: amount(f, 'casual'),
                medical: amount(f, 'medical'),
              })}
            >
              <label className="field">
                Proration
                <select name="proration" defaultValue={String(data.rates.proration)}>
                  <option>Manual</option>
                  <option>Calendar days</option>
                </select>
              </label>
              {Object.entries({
                employeeEPF: 'Employee EPF %',
                companyEPF: 'Employer EPF %',
                etf: 'ETF %',
                divisor: 'Days divisor',
                annual: 'Annual leave',
                casual: 'Casual leave',
                medical: 'Medical leave',
              }).map(([name, label]) => (
                <NumberField
                  key={name}
                  name={name}
                  step={['employeeEPF', 'companyEPF', 'etf'].includes(name) ? 0.01 : 1}
                  label={label}
                  max={
                    ['employeeEPF', 'companyEPF', 'etf'].includes(name) ? 100 : name === 'divisor' ? 31 : 366
                  }
                  value={Number(data.rates[name])}
                />
              ))}
            </Submit>
          )}
        </>
      )}
    </section>
  )
}
function Inputs({ session, period }: Period) {
  const [id, select] = useState('')
  const people = useView(session, finance + 'employees', list)
  const query = '?period=' + period + (id ? '&employee=' + id : '')
  const items = useView(session, finance + 'payItems' + query, list)
  const loans = useView(session, finance + 'advances' + (id ? '?employee=' + id : ''), list)
  const [item, choose] = useState<Record<string, unknown>>()
  const [notice, set] = useState('')
  function done() {
    set('Payroll inputs updated. Check eligibility again.')
    choose(undefined)
    items.refresh()
    loans.refresh()
  }
  return (
    <div className="stack">
      {people.status}
      <label className="field">
        Employee
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value)
            choose(undefined)
            set('')
          }}
        >
          <option value="">All employees</option>
          {people.data?.items.map((person) => (
            <option key={String(person.id)} value={String(person.id)}>
              {String(person.code)} · {String(person.name)}
            </option>
          ))}
        </select>
      </label>
      {notice && <span role="status">{notice}</span>}
      <h2>Pay items · {period}</h2>
      {items.status}
      {items.data && (
        <List
          items={items.data.items}
          more={items.data.more}
          action={
            allowed(session, 'payItems')
              ? (r) =>
                  r.cancelled ? (
                    'Cancelled'
                  ) : (
                    <button className="btn" onClick={() => choose(r)}>
                      Cancel item
                    </button>
                  )
              : undefined
          }
        />
      )}
      {item && (
        <Submit
          key={String(item.id)}
          session={session}
          path={finance + 'cancelPayItem'}
          title={'Cancel ' + item.component + ' · ' + item.name + ' · LKR ' + item.amount}
          done={done}
          body={(f) => ({ id: String(item.id), version: Number(item.version), note: text(f, 'note') })}
        >
          <Note />
          <button type="button" className="btn" onClick={() => choose(undefined)}>
            Close
          </button>
        </Submit>
      )}
      {id && allowed(session, 'payItems') && (
        <Submit
          session={session}
          key={'pay' + id}
          path={finance + 'payItem'}
          title={'Add pay item · ' + period}
          done={done}
          body={(f) => ({
            period,
            employee: id,
            component: text(f, 'component'),
            amount: amount(f, 'amount'),
            epf: f.has('epf'),
            etf: f.has('etf'),
            note: text(f, 'note'),
          })}
        >
          <label className="field">
            Component
            <select name="component">
              {['Bonus', 'Allowance', 'Incentive', 'Arrears', 'Deduction', 'APIT'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <NumberField min={1} name="amount" label="Amount (LKR)" />
          <label>
            <input type="checkbox" name="epf" /> Include in EPF
          </label>
          <label>
            <input type="checkbox" name="etf" /> Include in ETF
          </label>
          <Note />
        </Submit>
      )}
      <h2>Advances and loans</h2>
      {loans.status}
      {loans.data && <List items={loans.data.items} more={loans.data.more} />}
      {id && allowed(session, 'paySalaries') && (
        <Submit
          session={session}
          key={'loan' + id}
          path={finance + 'staffLoan'}
          title={'Issue advance · deductions start ' + period}
          done={done}
          body={(f) => ({
            employee: id,
            start: period,
            amount: amount(f, 'amount'),
            installment: amount(f, 'installment'),
            purpose: text(f, 'purpose'),
            note: text(f, 'note'),
            ...bank(f),
          })}
        >
          <label className="field">
            Purpose
            <select name="purpose">
              <option>Salary advance</option>
              <option>Staff loan</option>
            </select>
          </label>
          <NumberField name="amount" min={1} label="Amount (LKR)" />
          <NumberField name="installment" min={1} label="Monthly installment (LKR)" />
          <Note />
          <Bank />
        </Submit>
      )}
    </div>
  )
}
function PeriodView({ session, period }: Period) {
  const [id, select] = useState('')
  const [view, set] = useState('Runs')
  const root = branch(session) + 'payroll/runs'
  const records = useView(
    session,
    view === 'Runs'
      ? root + '?period=' + period
      : view === 'Payments'
        ? finance + 'salaryPayments?period=' + period
        : '',
    list,
  )
  const [notice, notify] = useState('')
  function done() {
    select('')
    set('Runs')
    records.refresh()
    notify('Payroll updated for ' + period)
  }
  return (
    <>
      <div className="row wrap">
        {['Runs', 'Inputs', 'Eligibility', 'Payments', 'Liabilities', 'Rules'].map((name) => (
          <button
            key={name}
            className={'btn ' + (view === name ? 'gold' : '')}
            onClick={() => {
              set(name)
              select('')
              notify('')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {records.status}
      {records.data && (
        <>
          <Reload
            refresh={() => {
              select('')
              records.refresh()
            }}
          />
          <List
            items={records.data.items}
            more={records.data.more}
            action={
              view === 'Runs'
                ? (r) => (
                    <button className="btn" onClick={() => select(String(r.id))}>
                      Inspect run
                    </button>
                  )
                : undefined
            }
          />
        </>
      )}
      {id && <Detail key={id} session={session} id={id} done={done} />}
      {view === 'Inputs' && <Inputs session={session} period={period} />}
      {view === 'Rules' && <Policy session={session} period={period} />}
      {view === 'Eligibility' && <Eligibility session={session} period={period} onSaved={done} />}
      {view === 'Liabilities' && <Liabilities session={session} period={period} />}
    </>
  )
}
export default function Payroll({ session }: Props) {
  const [period, change] = useState(today(session).slice(0, 7))
  return (
    <div className="stack">
      <h1>Payroll</h1>
      {session.actions.includes('payRead') && (
        <>
          <Month value={period} change={change} />
          <PeriodView key={period} period={period} session={session} />
        </>
      )}
      {session.user.role === 'Employee' &&
        session.workspace.linked &&
        session.actions.includes('ownStaff') && <Payslips session={session} />}
    </div>
  )
}
