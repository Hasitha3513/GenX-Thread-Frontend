import { acceptedOffer } from './offerRules.js'
import { ClockImports, ShiftSwaps } from './TimeControls'
import React, { useState } from 'react'
import {
  Act,
  Form,
  Field,
  Inputs,
  Metrics,
  Table,
  when,
  num,
  select,
  note,
  records,
  useApp,
  money,
  dateKey,
} from '../suite/kit'
import { workers, terms, employeeName, leaveTypes, periodOf, onStaff, inPeriod } from './pay'
import { contractTypes, bases, statuses, shifts, leaveBalance, attendanceIssues } from './people'
import { total } from '../suite/core'
export const text = (key, title, value = '', optional = false) => [
  key,
  title,
  'text',
  value,
  { maxLength: 120, optional },
]
export const personOptions = (db, m) => workers(db).filter((p) => inPeriod(p, m))
export const personField = (list) =>
  select('employee', 'Employee', list, (x) => (x.code || x.id) + ' · ' + x.name)
export const monthField = (key, title, m) => [key, title, 'month', m]
export function StaffForm({ m, p, candidate }) {
  const { db, run } = useApp()
  const day = dateKey()
  const offer=candidate?.controlled?acceptedOffer(db,candidate,day):null
  const t = offer || terms(db, p?.id, m) || p || {}
  const [basis, set] = useState(t.basis || 'Monthly')
  return (
    <Form
      button={p ? 'Save employment' : 'Register employee'}
      submit={(a) =>
        run(
          { ...a, id: p?.id, candidate: candidate?.id, op: 'Save employment', type: 'operation' },
          'Employee record saved',
        )
      }
    >
      <small>Demo records stay on this browser. Use fictitious contact and payroll data.</small>
      <h3>Employee profile</h3>
      <div className="two">
        <Inputs
          fields={[
            text('code', 'Employee no.', p?.code || p?.id),
            text('name', 'Full name', p?.name || candidate?.name),
            when('joined', 'Join date', p?.joined || offer?.joined || (m === periodOf(day) ? day : m + '-01'), {
              readOnly: !!p?.joined,
            }),
            text('epfNo', 'EPF member no.', p?.epfNo, true),
            text('phone', 'Phone', p?.phone || candidate?.contact, true),
            text('email', 'Work email', p?.email, true),
            text('emergency', 'Emergency contact', p?.emergency, true),
            text('bank', 'Bank / branch', p?.bank, true),
            [
              'account',
              'Account · last 4 only',
              'text',
              p?.account || '',
              { optional: true, maxLength: 4, pattern: '[0-9]{4}' },
            ],
          ]}
        />
      </div>
      <h3>Employment & pay</h3>
      <div className="two">
        <Inputs
          fields={[
            text('department', 'Department', t.department || candidate?.department),
            text('title', 'Designation', t.title || candidate?.role),
            text('site', 'Location / cost centre', t.site || db.branchName || 'Head office'),
            ['contract', 'Contract', contractTypes, t.contract],
            monthField('from', 'Effective month', offer?periodOf(offer.joined):m),
            ['until', 'Contract end', 'date', t.until || '', { optional: true }],
            ['roster', 'Usual shift', shifts, t.roster],
            num('standard', 'Regular hours / day', t.standard || 8, 1, 16),
          ]}
        />
        <Field
          title="Pay basis"
          options={bases}
          name="basis"
          value={basis}
          onChange={(e) => set(e.target.value)}
        />
        <Inputs
          fields={[
            num('salary', basis + ' wage · LKR', t.salary, 1),
            num('rate', 'OT per hour', t.rate || 0),
            num('allowance', 'Fixed monthly allowance', t.allowance || 0),
          ]}
        />
      </div>
      <Inputs fields={[note('Contract / change reference')]} />
      <small>
        Monthly pay uses recorded absences and unpaid leave. Review the partial month policy in Settings
        before approval.
      </small>
    </Form>
  )
}
export function Directory({ m }) {
  const { db, user, show } = useApp(),
    can = user.role !== 'Accounts'
  const people = workers(db),
    [filter, set] = useState('')
  const list = people.filter((p) =>
    [p.name, p.code, p.id, terms(db, p.id, m)?.department]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase()),
  )
  return (
    <>
      <div className="between wrap">
        <Field
          type="search"
          title="Find employee"
          placeholder="Name, number or team"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
        {can && (
          <button className="btn gold" onClick={() => show('New employee', <StaffForm m={m} />, true)}>
            Add employee
          </button>
        )}
      </div>
      <Table
        name="Employee-directory"
        headers="ID|Employee|Department|Position|Site|Contract|Joined|End|Pay basis|Wage|Status"
        rows={list.map((p) => {
          const t = terms(db, p.id, m)
          return [
            p.id,
            (p.code || p.id) + ' · ' + p.name,
            t?.department || p.department,
            t?.title,
            t?.site,
            t?.contract,
            p.joined,
            t?.until || '—',
            t?.basis || 'Legacy',
            money(t?.salary || p.salary),
            p.exit ? 'Exited' : inPeriod(p, m) ? 'Active' : 'Upcoming',
          ]
        })}
        actions={([id]) => {
          const p = people.find((x) => x.id === id)
          return (
            <>
              <button
                className="btn"
                onClick={() =>
                  show(
                    'Employee file',
                    <div className="stack">
                      <h2>{p.name}</h2>
                      <p>{[p.phone, p.email, p.emergency].filter(Boolean).join(' · ')}</p>
                      <p>
                        EPF {p.epfNo || 'Pending'} · {p.bank || 'Bank pending'}{' '}
                        {p.account && '••••' + p.account}
                      </p>
                      <Table
                        headers="Effective|Department|Position|Pay basis|Reference"
                        rows={records(db, 'employment')
                          .filter((x) => x.employee === id)
                          .map((x) => [x.from, x.department, x.title, x.basis, x.note])}
                      />
                      {p.exit && (
                        <p>
                          Exit · {p.exit} · {p.reason}
                        </p>
                      )}
                    </div>,
                    true,
                  )
                }
              >
                Profile
              </button>
              {can && !p.exit && (
                <button
                  className="btn"
                  onClick={() => show('Employment terms', <StaffForm m={m} p={p} />, true)}
                >
                  {p.code ? 'Edit' : 'Set up HR'}
                </button>
              )}
            </>
          )
        }}
      />
    </>
  )
}
function Clock({ m, old, crew = false, employee }) {
  const { db, run } = useApp()
  const [status, set] = useState(old?.status || 'Present'),
    [ids, check] = useState([]),
    [shift, change] = useState(old?.shift || (periodOf(dateKey()) === m ? dateKey() : m + '-01'))
  const staff = workers(db).filter((x) => onStaff(x, shift))
  const [id, choose] = useState(old?.employee || employee || staff[0]?.id)
  const current = staff.find((x) => x.id === id) || staff[0]
  const roster =
    !crew &&
    records(db, 'roster').find(
      (x) => !x.cancelled && x.employee === current?.id && x.start <= shift && x.end >= shift,
    )
  const t = terms(db, current?.id, shift.slice(0, 7))
  return (
    <Form
      button={old ? 'Save correction' : crew ? 'Mark selected crew' : 'Save attendance'}
      submit={(a) =>
        run(
          {
            ...a,
            employee: current?.id,
            shift,
            id: old?.id,
            ids,
            type: 'operation',
            op: old ? 'Correct shift' : crew ? 'Mark crew' : 'Mark shift',
          },
          'Attendance saved',
        )
      }
    >
      <Field
        title="Work date"
        type="date"
        required
        max={dateKey()}
        value={shift}
        readOnly={!!old}
        onChange={(e) => {
          change(e.target.value)
          check([])
        }}
      />
      {crew ? (
        <>
          <button
            type="button"
            className="link"
            onClick={() => check(ids.length ? [] : staff.map((x) => x.id))}
          >
            {ids.length ? 'Clear crew' : 'Select all'}
          </button>
          <div className="hr-checks">
            {staff.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(p.id)}
                  onChange={(e) => check(e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id))}
                />
                {p.code || p.id} · {p.name}
              </label>
            ))}
          </div>
        </>
      ) : (
        <Field
          title="Employee"
          disabled={!!old}
          required
          options={staff.map((x) => [x.id, x.name])}
          value={current?.id || ''}
          onChange={(e) => choose(e.target.value)}
        />
      )}
      <Field
        title="Attendance"
        options={statuses}
        name="status"
        value={status}
        onChange={(e) => set(e.target.value)}
      />
      <div className="two" key={current?.id + shift}>
        <Inputs
          fields={[
            ['roster', 'Shift', shifts, old?.roster || roster?.roster || t?.roster],
            text('site', 'Work location', old?.site || roster?.site || t?.site, true),
          ]}
        />
        {['Present', 'Half day'].includes(status) && (
          <Inputs
            fields={[
              ['start', 'Clock in', 'time', old?.start || roster?.clockIn || '08:00'],
              ['end', 'Clock out', 'time', old?.end || roster?.clockOut || '17:00'],
              num('pause', 'Break minutes', old?.pause ?? 60, 0, 720),
            ]}
          />
        )}
        {!crew && <Inputs fields={[num('commission', 'Commission · LKR', old?.commission || 0)]} />}
      </div>
      <small>
        OT starts after regular hours less unpaid breaks. Earlier clock-out times roll into the next day.
      </small>
      <Inputs fields={[text('note', old ? 'Correction reason' : 'Note', old?.note, !old)]} />
    </Form>
  )
}
export function Attendance({ m }) {
  const { db, show } = useApp(),
    people = personOptions(db, m)
  const rows = records(db, 'attendance').filter((x) => periodOf(x.shift) === m)
  const issues = attendanceIssues(db, m, dateKey())
  return (
    <>
      <Metrics
        items={[
          ['Present', rows.filter((x) => x.status === 'Present').length],
          ['Regular hours', +total(rows, 'regular').toFixed(2)],
          ['OT hours', +total(rows, 'hours').toFixed(2)],
          ['Unpaid days', rows.filter((x) => ['Unpaid', 'Absent'].includes(x.status)).length],
        ]}
      />
      <div className="row wrap">
        <button
          className="btn gold"
          disabled={!people.length}
          onClick={() => show('Mark attendance', <Clock m={m} />)}
        >
          Mark attendance
        </button>
        <button
          className="btn"
          disabled={!people.length}
          onClick={() => show('Crew attendance', <Clock m={m} crew />)}
        >
          Mark crew
        </button>
        {!people.length && <small>Add an employee for this month first.</small>}
      </div>
      <ClockImports m={m} />
      <details className="panel" open={issues.length > 0}>
        <summary>Roster exceptions · {issues.length}</summary>
        <p>
          Check late arrivals, early departures and unmarked past shifts against the planned times. These
          flags do not deduct pay.
        </p>
        <Table
          name={'Roster-check-' + m}
          headers="Date|Employee|Site|Planned|Actual|Status|Late (min)|Early out (min)"
          rows={issues.map((x) => [
            x.shift,
            employeeName(db, x.employee),
            x.site,
            x.expected,
            x.actual || '—',
            x.status,
            x.late ?? '—',
            x.early ?? '—',
          ])}
        />
      </details>
      <Table
        name="Attendance"
        headers="ID|Date|Employee|Shift|Site|Status|In|Out|Break|Regular h|OT h|Commission"
        rows={rows.map((x) => [
          x.id,
          x.shift,
          employeeName(db, x.employee),
          x.roster,
          x.site,
          x.status,
          x.start,
          x.end,
          x.pause,
          x.regular,
          x.hours,
          money(x.commission),
        ])}
        actions={([id]) => {
          const row = rows.find((x) => x.id === id)
          return (
            !row.request && (
              <button className="btn" onClick={() => show('Adjust attendance', <Clock old={row} m={m} />)}>
                Correct
              </button>
            )
          )
        }}
      />
      <details className="panel">
        <summary>Correction history</summary>
        <Table
          headers="Shift|Employee|Previous status|Previous OT|Reason|Operator"
          rows={records(db, 'attendanceEdit')
            .filter((x) => periodOf(x.prior.shift) === m)
            .map((x) => [
              x.prior.shift,
              employeeName(db, x.prior.employee),
              x.prior.status,
              x.prior.hours,
              x.reason,
              x.user,
            ])}
        />
      </details>
    </>
  )
}
export function Leave({ m, self }) {
  const { db, user } = useApp(),
    manager = user.role === 'Manager'
  const people = personOptions(db, m).filter((x) => !self || x.id === self)
  const rows = records(db, 'absence').filter(
    (x) =>
      (!self || x.employee === self) &&
      (x.status === 'Pending' || (m >= periodOf(x.start) && m <= periodOf(x.end))),
  )
  return (
    <>
      <div className="row wrap">
        {user.role !== 'Accounts' && (
          <Act
            op="Request staff leave"
            primary
            disabled={!people.length}
            fields={[
              personField(people),
              ['leaveType', 'Leave type', leaveTypes],
              when('start', 'From'),
              when('end', 'Through'),
              note(),
            ]}
          />
        )}
        <small>
          Requests count calendar days including both dates. Approved requests populate attendance. Pending
          requests appear in every month.
        </small>
      </div>
      <Table
        name="Leave-requests"
        headers="Ref|Employee|Type|From|Through|Days|Reason|Status|Reviewer"
        rows={rows.map((x) => [
          x.id,
          employeeName(db, x.employee),
          x.leaveType,
          x.start,
          x.end,
          x.days,
          x.note,
          x.status,
          x.reviewedBy,
        ])}
        actions={([id, , , , , , , state]) =>
          manager && (
            <>
              {state === 'Pending' && (
                <Act
                  op="Review staff leave"
                  params={{ id }}
                  fields={[['status', 'Decision', ['Approved', 'Rejected']]]}
                />
              )}
              {['Approved', 'Pending'].includes(state) && (
                <Act op="Cancel staff leave" params={{ id }} fields={[note()]} />
              )}
            </>
          )
        }
      />
      <h3>{m.slice(0, 4)} · Available leave days</h3>
      <Table
        headers="Employee|Annual|Casual|Medical"
        rows={people.map((p) => [
          p.name,
          ...leaveTypes.slice(0, 3).map((t) => leaveBalance(db, p.id, m.slice(0, 4), t, m)),
        ])}
      />
    </>
  )
}
export function Roster({ m }) {
  const { db } = useApp(),
    people = personOptions(db, m),
    list = records(db, 'roster').filter((x) => periodOf(x.start) <= m && periodOf(x.end) >= m)
  return (
    <>
      <div>
        <Act
          primary
          op="Plan shifts"
          disabled={!people.length}
          fields={[
            personField(people),
            ['roster', 'Shift', shifts],
            when('start', 'From'),
            when('end', 'Through'),
            ['clockIn', 'Starts', 'time', '08:00'],
            ['clockOut', 'Ends', 'time', '17:00'],
            text('site', 'Site'),
          ]}
        />
      </div>
      <ShiftSwaps m={m} />
      <Table
        headers="Plan|Employee|Period|Shift|Hours|Site|Status"
        rows={list.map((x) => [
          x.id,
          employeeName(db, x.employee),
          x.start + ' → ' + x.end,
          x.roster,
          x.clockIn + '–' + x.clockOut,
          x.site,
          x.cancelled ? 'Cancelled' : 'Planned',
        ])}
        actions={([id, , , , , , state]) =>
          state === 'Planned' && <Act op="Cancel roster" params={{ id }} fields={[note()]} />
        }
      />
    </>
  )
}
