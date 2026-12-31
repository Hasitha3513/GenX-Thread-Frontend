import { ShiftSwaps } from './TimeControls'
import OperationsDesk from '../advanced/OperationsDesk'
import StandardWorkpapers from '../advanced/StandardWorkpapers'
import React, { useState } from 'react'
import { Users, CalendarDays, ArrowUpRight, CalendarCheck, Wallet, Banknote } from 'lucide-react'
import { Desk, Act, Table, BarList, records, dateKey, useApp, money } from '../suite/kit'
import { signOut, Logo } from '../context'
import { total } from '../suite/core'
import { portalProfile } from './lifecycle'
import { workers, periodOf, terms, estimate, employeeName, dues, dueRows } from './pay'
import { personOptions, StaffForm, Attendance, Leave, Directory, Roster } from './team'
import { Policy, Payroll, Slip, Advances, Contributions, PayItems } from './Comp'
import { Records, Recruitment } from './Talent'
import { sampleAdded } from './samples'
import './hr.css'
function Month({ m, set }) {
  return (
    <label className="hr-month">
      <CalendarDays size={16} />
      <input
        aria-label="Payroll period"
        type="month"
        required
        value={m}
        onChange={(e) => {
          if (e.target.value) set(e.target.value)
        }}
      />
    </label>
  )
}
function Overview({ m, choose }) {
  const { db, user, show } = useApp()
  const people = personOptions(db, m),
    paid = records(db, 'payroll').filter((p) => p.period === m),
    day = dateKey()
  const data = people.map((p) => ({ p, b: paid.find((x) => x.employee === p.id) || estimate(db, p.id, m) }))
  const logs = records(db, 'attendance').filter((x) => x.shift === day)
  const pending = records(db, 'absence').filter((x) => x.status === 'Pending')
  const slips = records(db, 'slip').filter((x) => x.period === m && x.status === 'Pending')
  const byDept = Object.entries(
    data.reduce((s, { p, b }) => {
      const dept = b.department || p.department
      s[dept] = (s[dept] || 0) + (b.cost ?? b.net)
      return s
    }, Object.create(null)),
  )
  const expiring = people.filter((p) => {
    const x = terms(db, p.id, m)
    return x?.until && x.until <= dateKey(30) && !p.exit
  })
  const tasks = records(db, 'staffFile').filter((x) => !x.closed && x.due <= day)
  const actions = [
    ['Pending leave', pending.length, 'Leave'],
    ['Payslips to review', slips.length, 'Payroll'],
    ['Contracts due within 30 days', expiring.length, 'Employees'],
    ['HR tasks due', tasks.length, 'HR files'],
  ]
  return (
    <>
      <div className="hr-banner">
        <div>
          <small>NET PAYROLL · {m}</small>
          <strong>{money(total(data, (x) => x.b.net))}</strong>
          <span>
            Paid {money(total(paid, 'net'))} · {paid.length} of {people.length} employees
          </span>
        </div>
        <div
          className="hr-ring"
          style={{ '--paid': (people.length ? (100 * paid.length) / people.length : 0) + '%' }}
        >
          <b>{people.length ? Math.round((100 * paid.length) / people.length) : 0}%</b>
        </div>
      </div>
      <div className="hr-kpis">
        {[
          [Users, 'Employees', people.length, 'Employees'],
          [
            CalendarCheck,
            'Present today',
            logs.filter((x) => ['Present', 'Half day'].includes(x.status)).length,
            'Attendance',
          ],
          [Wallet, 'Employer cost', money(total(data, (x) => x.b.cost ?? x.b.net)), 'Payroll'],
          [
            Banknote,
            'EPF & ETF due',
            money(total(['EPF', 'ETF'], (k) => total(dueRows(db, m, k), (x) => dues(x)[k]))),
            'Contributions',
          ],
        ].map(([Icon, title, val, page]) => (
          <button key={title} onClick={() => choose(page)}>
            <Icon size={19} />
            <small>{title}</small>
            <strong>{val}</strong>
          </button>
        ))}
      </div>
      {user.role === 'Manager' && !!workers(db).length && !sampleAdded(db) && (
        <div className="panel between wrap">
          <span>Try HR with fictional staff alongside your existing team.</span>
          <Act
            op="Create sample team"
            info={
              <p>
                Add sample staff, shifts and pay items to this branch once. Existing staff and payments will
                stay unchanged.
              </p>
            }
          >
            Add sample staff
          </Act>
        </div>
      )}
      {!workers(db).length && (
        <section className="panel stack">
          <h2>Set up your workforce</h2>
          <p>
            Register monthly staff, daily labour or hourly workers. Use sample data only in this public demo.
          </p>
          <div className="row wrap">
            {user.role !== 'Accounts' && (
              <button className="btn gold" onClick={() => show('New employee', <StaffForm m={m} />, true)}>
                Add employee
              </button>
            )}
            {user.role === 'Manager' && (
              <Act
                op="Create sample team"
                info={
                  <p>
                    Add eight fictional workers and today’s shifts to this branch for a payroll walkthrough.
                  </p>
                }
              />
            )}
          </div>
        </section>
      )}
      <div className="two">
        <section className="panel stack">
          <h3>Action list</h3>
          {actions
            .filter((x) => x[2] !== 'HR files' || user.role !== 'Accounts')
            .map(([title, n, page]) => (
              <button className="hr-action" key={page} onClick={() => choose(page)}>
                <span>{title}</span>
                <b>{n}</b>
                <ArrowUpRight size={16} />
              </button>
            ))}
        </section>
        <div className="stack">
          <h3>Payroll cost by department</h3>
          {byDept.length ? (
            <BarList data={byDept} />
          ) : (
            <p>Department totals appear once employees are registered.</p>
          )}
        </div>
      </div>
      <small>
        Current period estimates include recorded attendance and pay items. Paid salaries use the posted
        snapshot.
      </small>
    </>
  )
}
function Reports({ m }) {
  const { db } = useApp()
  const paid = records(db, 'payroll').filter((p) => p.period === m)
  const logs = records(db, 'attendance').filter((x) => periodOf(x.shift) === m)
  const people = personOptions(db, m)
  return (
    <>
      <h3>Cost centres</h3>
      <Table
        name="HR-costs"
        headers="Department|Headcount|Regular h|OT h|Payroll paid|Employer cost"
        rows={[...new Set(people.map((x) => terms(db, x.id, m)?.department || x.department))].map((d) => {
          const set = people.filter((x) => (terms(db, x.id, m)?.department || x.department) === d)
          const ids = set.map((x) => x.id),
            work = logs.filter((x) => ids.includes(x.employee)),
            wages = paid.filter((x) => ids.includes(x.employee))
          return [
            d,
            ids.length,
            +total(work, 'regular').toFixed(2),
            +total(work, 'hours').toFixed(2),
            total(wages, 'net'),
            total(wages, (x) => x.cost ?? x.net),
          ]
        })}
      />
      <h3>Salary disbursements</h3>
      <Table
        name={'Salary-register-' + m}
        headers="Date|Payment|Employee|Method|Bank|Last 4|Reference|Net LKR|Operator"
        rows={paid.map((x) => [
          x.date,
          x.id,
          x.name || employeeName(db, x.employee),
          x.method || 'Bank transfer',
          x.bank,
          x.account && '••••' + x.account,
          x.reference,
          x.net,
          x.user,
        ])}
      />
      <h3>Contract and renewal register</h3>
      <Table
        name="Renewals"
        headers="Employee|Title|Type|Start|End|Site"
        rows={people.map((p) => {
          const x = terms(db, p.id, m)
          return [p.name, x?.title, x?.contract, p.joined, x?.until, x?.site]
        })}
      />
      <h3>Payroll activity</h3>
      <Table
        name="HR-activity"
        headers="Date|Operator|Activity|Record"
        rows={db.ops
          .filter(
            (x) =>
              [
                'payroll',
                'payRun',
                'runReview',
                'slip',
                'employment',
                'remittance',
                'attendanceEdit',
                'payItem',
                'staffLoan',
                'payPolicy',
              ].includes(x.kind) && periodOf(x.date) === m,
          )
          .map((x) => [x.date, x.user, x.kind, x.id])}
      />
    </>
  )
}
export function PeopleDesk() {
  const { user } = useApp(),
    [m, set] = useState(periodOf(dateKey())),
    [active, choose] = useState('Overview')
  const modules = {
    Overview,
    Employees: Directory,
    Attendance,
    Roster,
    Leave,
    'Pay items': PayItems,
    Payroll,
    Advances,
    Contributions,
    Recruitment,
    'HR files': Records,
    Reports,
    Settings: Policy,
    ...(user.role==='HR'?{'Operations controls':()=> <OperationsDesk embedded />}:{}),
    'Standards workpapers': () => <StandardWorkpapers embedded />,
  }
  if (user.role === 'Accounts') {
    delete modules.Recruitment
    delete modules['HR files']
    delete modules.Roster
  }
  const View = modules[active] || Overview
  return (
    <Desk
      title="HR & payroll"
      note="Employees, labour and salary management · Frontend demo"
      actions={
        <>
          {user.role === 'Manager' && (
            <a href="#settings/access" className="btn">
              ERP access
            </a>
          )}
          <Month m={m} set={set} />
        </>
      }
      tabs={Object.keys(modules)}
      active={active}
      onTab={choose}
    >
      <div className="hr stack">
        <View key={m + active} m={m} choose={choose} />
      </div>
    </Desk>
  )
}
function Self() {
  const { db, user, show } = useApp(),
    [m, set] = useState(periodOf(dateKey()))
  const id = portalProfile(db, user)?.employee
  if (!id) return <p>Employee profile is unavailable.</p>
  const p = workers(db).find((x) => x.id === id)
  return (
    <Desk title="My employment" note={p.name + ' · ' + p.code} actions={<Month m={m} set={set} />}>
      <h3>My payslips</h3>
      {!records(db, 'slip').some((x) => x.employee === id && x.period === m && x.status === 'Paid') && (
        <small>No paid slip for this month.</small>
      )}
      {records(db, 'slip')
        .filter((x) => x.employee === id && x.period === m && x.status === 'Paid')
        .map((x) => (
          <button className="btn" key={x.id} onClick={() => show('Payslip', <Slip r={x} />)}>
            {x.period} · {money(x.net)} · View payslip
          </button>
        ))}
      <h3>My roster</h3>
      {!records(db, 'roster').some(
        (x) => x.employee === id && !x.cancelled && periodOf(x.start) <= m && periodOf(x.end) >= m,
      ) && <small>No shifts scheduled for this month.</small>}
      {records(db, 'roster')
        .filter((x) => x.employee === id && !x.cancelled && periodOf(x.start) <= m && periodOf(x.end) >= m)
        .map((x) => (
          <p key={x.id}>
            {x.start} – {x.end} · {x.roster} · {x.clockIn} – {x.clockOut} · {x.site}
          </p>
        ))}
      <ShiftSwaps m={m} self={id} />
      <h3>My attendance</h3>
      <Table
        headers="Day|Status|In|Out|Regular hours|OT"
        rows={records(db, 'attendance')
          .filter((x) => x.employee === id && periodOf(x.shift) === m)
          .map((x) => [x.shift, x.status, x.start, x.end, x.regular, x.hours])}
      />
      <h3>My leave</h3>
      <Leave m={m} self={id} />
    </Desk>
  )
}
export function PeoplePortal() {
  const { user } = useApp()
  return (
    <div className="hr-portal">
      <header className="between noprint">
        <Logo />
        <small>
          {user.name} · {user.role}
        </small>
        <button className="btn" onClick={signOut}>
          Sign out
        </button>
      </header>
      <main>{user.role === 'HR' ? <PeopleDesk /> : <Self />}</main>
    </div>
  )
}
