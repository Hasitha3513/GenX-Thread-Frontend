import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  ArrowUpRight,
  Clock3,
  IdCard,
  KeyRound,
  SlidersHorizontal,
} from 'lucide-react'
import { Field, Form, useApp } from '../context'
import { dateKey } from '../domain'
import { records } from '../suite/core'
import { Table } from '../suite/kit'
import { roleCommands } from '../suite/actions'
import { workers } from '../hr/pay'
import { staffStatus, weekdays, erpRoles, hrIdentity, branchKey, todayLocal } from '../hr/permissions'
import './userAccess.css'

const label = (key) =>
  key
    .replace(/^op:/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (x) => x.toUpperCase())
const enabled = (s) => s === 'Active'
const mode = (row) => (row?.readOnly ? 'View only' : 'Read and write')
const swap = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
const windowText = (p) =>
  [
    p?.days?.length < 7 ? p.days.join(', ') : 'Every day',
    p?.start ? p.start + '–' + p.end : 'All hours',
    p?.from && 'From ' + p.from,
    p?.until && 'Until ' + p.until,
  ]
    .filter(Boolean)
    .join(' · ')
function roster(db) {
  const accounts = records(db, 'staff').filter((x) => x.role !== 'Employee')
  return workers(db).map((person) => ({
    ...hrIdentity(db, person.id, dateKey()),
    account: accounts.find((x) => x.employee === person.id),
  }))
}
function AccessEditor({ account, selected }) {
  const { db, run } = useApp(),
    legacy = account && !account.employee,
    portal = account?.role === 'Employee',
    fixed = !!account?.employee
  const available = roster(db).filter((x) => !x.issue && !x.account)
  const [id, pick] = useState(account?.employee || selected || ''),
    [role, assign] = useState(account?.role || 'Sales')
  const [active, enable] = useState(account?.active ?? true),
    [readOnly, view] = useState(account?.readOnly ?? true)
  const [policy, set] = useState({
    from: '',
    until: '',
    start: '',
    end: '',
    department: '',
    site: '',
    days: weekdays,
    denied: [],
    ...account?.policy,
  })
  const [preview, simulate] = useState({ day: dateKey(), time: todayLocal().slice(11, 16) })
  const [query, search] = useState('')
  const [login, rename] = useState('')
  const { person, job, issue } = hrIdentity(db, id, dateKey())
  const update = (change) => set((p) => ({ ...p, ...change }))
  const locks = ['department', 'site'].filter((k) => policy[k] && policy[k] !== job?.[k])
  const commands = roleCommands(role).sort((a, b) => label(a).localeCompare(label(b)))
  const count = commands.length - policy.denied.length
  const invalid = !policy.days.length
    ? 'Select at least one workday.'
    : policy.from && policy.until && policy.until < policy.from
      ? 'Check the end date.'
      : !policy.start !== !policy.end || (policy.start && policy.start === policy.end)
        ? 'Enter two different times or clear both.'
        : locks.length
          ? 'HR details have changed. Review and update the locked fields.'
          : ''
  const candidate = { active, role, policy, branch: branchKey(db), employee: id }
  const outcome =
    invalid ||
    (!preview.day || !preview.time
      ? 'Set preview date and time'
      : staffStatus(db, candidate, preview.day, preview.time))
  const action = account ? 'Change employee access' : 'Add employee login'
  function submit(data) {
    run(
      {
        type: 'operation',
        op: action,
        employee: id,
        id: account?.id,
        version: account?.accessVersion || 0,
        login,
        role,
        state: active ? 'Active' : 'Disabled',
        mode: mode({ readOnly }),
        policy,
        note: data.note,
      },
      account
        ? 'Access updated. Sign in again to apply changes.'
        : 'Created staff-' + login.trim().toLowerCase() + ' · Demo password Demo123',
    )
  }
  const input = (key, title, type) => (
    <Field
      type={type}
      name={key}
      title={title}
      value={policy[key]}
      onChange={(e) => update({ [key]: e.target.value })}
    />
  )
  return (
    <Form
      button={legacy ? 'Link and save' : account ? 'Save permissions' : 'Create account'}
      submit={submit}
      disabled={!!(issue || invalid)}
    >
      <div className="ua-editor">
        {!fixed && (
          <Field
            title="HR employee"
            required
            name="employee"
            value={id}
            options={[
              ['', 'Select an active employee'],
              ...available.map(({ person: p, job: j }) => [
                p.id,
                p.code + ' · ' + p.name + ' · ' + j.department,
              ]),
            ]}
            onChange={(e) => {
              pick(e.target.value)
              update({ site: '', department: '' })
            }}
          />
        )}
        {legacy && (
          <p className="ua-alert">
            This older login is blocked. Check the owner before linking it to a permanent HR record.
          </p>
        )}
        {person && (
          <div className="ua-profile">
            <IdCard />
            <div>
              <b>
                {person.name} · {person.code}
              </b>
              <small>
                {[job?.title, job?.department, job?.site, db.branchName || 'Colombo']
                  .filter(Boolean)
                  .join(' / ')}
              </small>
            </div>
          </div>
        )}
        {id && issue && <p className="ua-alert">{issue}. Check employment details in HR.</p>}
        <div className="two">
          {account ? (
            <Field title="Username" readOnly value={account.login} />
          ) : (
            <Field
              title="Username"
              name="login"
              placeholder="e.g. maya"
              required
              minLength={2}
              maxLength={24}
              pattern={'[a-zA-Z0-9\\-]{2,24}'}
              value={login}
              onChange={(e) => rename(e.target.value)}
            />
          )}
          <Field
            title="Role"
            name="role"
            options={portal ? ['Employee'] : erpRoles}
            value={role}
            onChange={(e) => {
              assign(e.target.value)
              view(true)
              update({ denied: [] })
              search('')
            }}
          />
          <Field
            title="Access mode"
            name="mode"
            options={['View only', 'Read and write']}
            value={mode({ readOnly })}
            onChange={(e) => view(e.target.value === 'View only')}
          />
          <Field
            title="Account status"
            name="state"
            options={['Active', 'Disabled']}
            value={active ? 'Active' : 'Disabled'}
            onChange={(e) => enable(e.target.value === 'Active')}
          />
        </div>
        <small>
          Demo login <b>{account?.login || 'staff-' + (login.toLowerCase() || '…')}</b> · Password{' '}
          <b>Demo123</b>. Role changes start in view-only mode.
        </small>
        <h3>
          <SlidersHorizontal /> Attribute rules · ABAC
        </h3>
        <small>
          Access always requires active employment and this branch. Pin the HR assignment to stop access after
          a transfer.
        </small>
        <div className="two">
          {['department', 'site'].map((k) => (
            <label key={k} className="ua-toggle">
              <input
                type="checkbox"
                name={'lock-' + k}
                disabled={!job}
                checked={!!policy[k]}
                onChange={(e) => update({ [k]: e.target.checked ? job[k] : '' })}
              />
              <span>
                Lock {k}
                <small>{policy[k] || job?.[k] || 'Choose an employee first'}</small>
              </span>
            </label>
          ))}
        </div>
        {locks.length > 0 && (
          <button
            type="button"
            className="btn"
            onClick={() => update(Object.fromEntries(locks.map((k) => [k, job?.[k] || ''])))}
          >
            Use current HR assignment
          </button>
        )}
        <div className="two">
          {input('from', 'Valid from', 'date')}
          {input('until', 'Valid through', 'date')}
          {input('start', 'Start time · Colombo', 'time')}
          {input('end', 'End time · Colombo', 'time')}
        </div>
        <div className="ua-days" aria-label="Allowed days">
          {weekdays.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={policy.days.includes(k)}
              onClick={() => update({ days: swap(policy.days, k) })}
            >
              {k}
            </button>
          ))}
        </div>
        <small>
          Leave dates and times blank for unrestricted hours. Overnight shifts follow the starting weekday.
        </small>
        {!readOnly && (
          <details className="ua-block">
            <summary>
              Allowed actions · {count} of {commands.length}
            </summary>
            <p>
              Uncheck actions to block them for this account. The role still determines which screens are
              visible. Related steps may require more than one action.
            </p>
            <div className="row wrap">
              <Field
                type="search"
                title="Find action"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <button type="button" className="btn" onClick={() => update({ denied: [] })}>
                Allow all
              </button>
              <button type="button" className="btn" onClick={() => update({ denied: commands })}>
                Block all
              </button>
            </div>
            <div className="ua-options">
              {commands
                .filter((k) => label(k).toLowerCase().includes(query.trim().toLowerCase()))
                .map((k) => (
                  <label className="ua-toggle" key={k}>
                    <input
                      type="checkbox"
                      checked={!policy.denied.includes(k)}
                      onChange={() => update({ denied: swap(policy.denied, k) })}
                    />
                    {label(k)}
                  </label>
                ))}
            </div>
          </details>
        )}
        <div className="ua-preview">
          <h3>
            <Clock3 /> Preview access
          </h3>
          <div className="two">
            <Field
              type="date"
              title="Test date"
              value={preview.day}
              onChange={(e) => simulate({ ...preview, day: e.target.value })}
            />
            <Field
              type="time"
              title="Test time · Colombo"
              value={preview.time}
              onChange={(e) => simulate({ ...preview, time: e.target.value })}
            />
          </div>
          <strong role="status" className={enabled(outcome) ? 'ua-ok' : 'ua-no'}>
            {enabled(outcome)
              ? 'Allowed · ' + role + ' · ' + (readOnly ? 'View only' : count + ' actions')
              : 'Blocked · ' + outcome}
          </strong>
        </div>
        <Field
          name="note"
          title="Reason for access change"
          required
          maxLength={160}
          placeholder="e.g. Assigned to the Colombo counter"
        />
        {invalid && <small className="ua-no">{invalid}</small>}
      </div>
    </Form>
  )
}

function History({ changes }) {
  return (
    <section className="stack">
      <h3>Permission history</h3>
      <Table
        name="Access-changes"
        headers="Date|Changed by|Login|Revision|Role|Access|Status|Conditions|Blocked actions|Reason"
        rows={changes.map((x) => [
          x.date,
          x.user,
          x.login,
          x.version,
          x.role,
          mode(x),
          x.active ? 'Active' : 'Disabled',
          [x.policy.department, x.policy.site, windowText(x.policy)].filter(Boolean).join(' / '),
          x.policy.denied.map(label).join(', ') || '—',
          x.note,
        ])}
      />
    </section>
  )
}

export function UserAccess() {
  const { db, user, show } = useApp()
  const [filter, setFilter] = useState('All'),
    [term, search] = useState(''),
    [tab, choose] = useState('Accounts')
  if (user.role !== 'Manager') return null
  const directory = roster(db)
  const available = directory.filter((x) => !x.account && !x.issue)
  const accounts = records(db, 'staff').map((a) => ({ ...a, status: staffStatus(db, a) }))
  const history = records(db, 'staffPermission')
  const count = accounts.filter((x) => enabled(x.status)).length
  const showAccount = (account, selected) =>
    show(
      account ? 'Edit access · ' + account.login : 'Create ERP account',
      <AccessEditor account={account} selected={selected} />,
      true,
    )
  const matching = (xs) =>
    xs.filter((x) =>
      [x.person?.name, x.person?.code, x.job?.department, x.account?.login, x.account?.name, x.job?.site]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    )
  const entries = matching(
    accounts.map((account) => ({ ...hrIdentity(db, account.employee, dateKey()), account })),
  ).filter(
    ({ account: a }) =>
      filter === 'All' ||
      (filter === 'Active' && enabled(a.status)) ||
      (filter === 'Blocked' && !enabled(a.status)) ||
      a.role === filter,
  )
  return (
    <div className="ua-root stack">
      <section className="ua-head">
        <div>
          <small>
            <ShieldCheck /> {db.branchName || 'Colombo'} · {branchKey(db)}
          </small>
          <h2>Staff accounts</h2>
          <p>Choose an HR employee, assign a role and set sign-in conditions.</p>
        </div>
        <button className="btn gold" disabled={!available.length} onClick={() => showAccount()}>
          <UserPlus /> Create ERP account
        </button>
      </section>
      <div className="ua-metrics">
        {[
          ['Eligible HR staff', available.length, 'HR directory'],
          ['Active logins', count, 'Accounts'],
          ['Blocked or disabled', accounts.length - count, 'Accounts'],
          ['Access changes', history.length, 'History'],
        ].map(([title, num, destination], i) => (
          <button
            key={title}
            onClick={() => {
              choose(destination)
              setFilter(i === 2 ? 'Blocked' : i === 1 ? 'Active' : 'All')
              search('')
            }}
          >
            <small>{title}</small>
            <b>{num}</b>
          </button>
        ))}
      </div>
      {accounts.some((x) => !x.employee) && (
        <div className="ua-alert">
          <ShieldAlert /> Unlinked logins are blocked. Use Link HR record to restore access.
        </div>
      )}
      <div className="between wrap">
        <div className="row wrap">
          {['Accounts', 'HR directory', 'History'].map((t) => (
            <button
              className={'btn ' + (t === tab ? 'ua-current' : '')}
              aria-pressed={t === tab}
              key={t}
              onClick={() => {
                choose(t)
                search('')
                setFilter('All')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <a className="link" href="#payroll">
          Open HR & payroll <ArrowUpRight size={15} />
        </a>
      </div>
      {tab === 'History' ? (
        <History changes={history} />
      ) : (
        <>
          <div className="ua-tools">
            <Field
              title="Search staff"
              type="search"
              value={term}
              placeholder="Name, staff number, team or username"
              onChange={(e) => search(e.target.value)}
            />
            {tab === 'Accounts' && (
              <Field
                title="Filter accounts"
                options={['All', 'Active', 'Blocked', ...erpRoles, 'Employee']}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
          </div>
          {tab === 'Accounts' && (
            <>
              {!accounts.length ? (
                <section className="panel ua-empty">
                  <KeyRound />
                  <h3>No named accounts yet</h3>
                  <p>
                    Use the HR directory to choose a member of staff. The built-in demo logins stay separate.
                  </p>
                  <button type="button" className="btn" onClick={() => choose('HR directory')}>
                    Choose from HR
                  </button>
                </section>
              ) : (
                <div className="ua-rows">
                  {entries.map(({ person, job, account: a }) => (
                    <article className="ua-row" key={a.id}>
                      <div>
                        <b>{person?.name || a.name}</b>
                        <small>
                          {a.login} · {person?.code || 'Unlinked'}
                        </small>
                      </div>
                      <div>
                        <b>
                          {a.role} · {mode(a)}
                        </b>
                        <small>
                          {job?.department || '—'} / {job?.site || '—'}
                        </small>
                      </div>
                      <div>
                        <strong className={enabled(a.status) ? 'ua-ok' : 'ua-no'}>{a.status}</strong>
                        <small>{windowText(a.policy)}</small>
                      </div>
                      <button
                        className="btn"
                        disabled={
                          a.employee ? !!hrIdentity(db, a.employee, dateKey()).issue : !available.length
                        }
                        onClick={() => showAccount(a)}
                      >
                        {a.employee ? 'Edit ABAC' : 'Link HR record'}
                      </button>
                    </article>
                  ))}
                  {!entries.length && <div className="panel">No matching accounts</div>}
                </div>
              )}
              <small>
                Sign in with the staff username and Demo123. Editing access ends existing sessions. Only use
                fictional data in this browser demo.
              </small>
            </>
          )}
          {tab === 'HR directory' && (
            <div className="ua-rows">
              {matching(directory).map(({ person: p, job, issue, account }) => (
                <article key={p.id} className="ua-row">
                  <div>
                    <b>{p.name}</b>
                    <small>
                      {p.code || p.id} · {job?.title || 'No terms'}
                    </small>
                  </div>
                  <div>
                    <b>{job?.department || p.department}</b>
                    <small>{job?.site}</small>
                  </div>
                  <strong className={issue ? 'ua-no' : 'ua-ok'}>
                    {issue || account?.login || 'Available'}
                  </strong>
                  <button disabled={!!issue} className="btn" onClick={() => showAccount(account, p.id)}>
                    {account ? 'Edit ABAC' : 'Grant access'}
                  </button>
                </article>
              ))}
              {!matching(directory).length && (
                <p className="panel">No matching HR employees. Add staff in HR & payroll.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
