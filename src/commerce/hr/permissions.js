import { staffSuspended } from '../../domain/operations/governance.ts'
import { accessWindowIssue } from '../../domain/rules/accessWindow.js'
import { ensure, required, date, choice, records } from '../suite/core.js'
import { terms, workers, periodOf } from './pay.js'

export const erpRoles = ['Sales', 'Inventory', 'Accounts', 'HR']
export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const branchKey = (db) => db.branchId || 'HQ'
export const todayLocal = () => new Date(Date.now() + 19800000).toISOString()
export const loginScope = (s) =>
  JSON.stringify([s.branch, s.id, s.login, s.role, s.readOnly, s.employee, s.accessVersion || 0])
export const commandKey = (a) => (a.type === 'operation' ? 'op:' + a.op : a.type)
export const hrIdentity = (db, id, day) => {
  const person = workers(db).find((p) => p.id === id)
  const job = person && terms(db, id, periodOf(day))
  const issue = !person
    ? 'Link HR record'
    : person.exit
      ? 'Employment ended'
      : !person.code || !person.joined
        ? 'Missing HR profile'
        : person.joined > day
          ? 'Not yet employed'
          : !job
            ? 'No current terms'
            : job.until && job.until < day
              ? 'Contract ended'
              : ''
  return { person, job, issue }
}
export function staffStatus(db, s, day = todayLocal().slice(0, 10), time = todayLocal().slice(11, 16)) {
  if (!s || !s.active) return 'Disabled'
  if (staffSuspended(db,s.id,day)) return 'Suspended'
  if (s.branch !== branchKey(db)) return 'Different branch'
  if (![...erpRoles, 'Employee'].includes(s.role)) return 'Invalid role'
  const { issue, job } = hrIdentity(db, s.employee, day)
  if (issue) return issue
  const p = s.policy || {}
  if (p.department && job.department !== p.department) return 'Department changed'
  if (p.site && job.site !== p.site) return 'Site changed'
  if (p.from && day < p.from) return 'Starts ' + p.from
  if (p.until && day > p.until) return 'Expired'
  // A shift that spans midnight belongs to its starting weekday.
  const overnight = p.start && p.end && p.end < p.start
  let index = (new Date(day + 'T00:00Z').getUTCDay() + 6) % 7
  if (overnight && time < p.end) index = (index + 6) % 7
  if (p.days && !p.days.includes(weekdays[index])) return 'Outside workdays'
  if (p.start && p.end && (overnight ? time >= p.end && time < p.start : time < p.start || time >= p.end))
    return 'Outside hours'
  return 'Active'
}
export function checkOperator(db, u, a, day = todayLocal().slice(0, 10)) {
  if (!u?.id?.startsWith('staff-')) return
  const member = records(db, 'staff').find((s) => s.login === u.id)
  ensure(
    member &&
      member.role === u.role &&
      staffStatus(db, member, day) === 'Active' &&
      (u.scope === undefined || u.scope === loginScope(member)),
    'Staff access changed. Sign in again.',
  )
  ensure(!member.readOnly, 'This employee has view-only access.')
  ensure(
    !member.policy?.denied?.includes(commandKey(a)),
    'This action is disabled in your account permissions.',
  )
}
function rules(input, job, allowed) {
  const p = input || {}
  const from = p.from ? date(p.from) : '',
    until = p.until ? date(p.until, from || undefined) : ''
  const start = p.start || '',
    end = p.end || ''
  const days = p.days ?? weekdays
  const issue = accessWindowIssue({ start, end, from, until, days })
  ensure(!issue, issue)
  ensure(
    Array.isArray(days) && days.length && days.every((x) => weekdays.includes(x)),
    'Choose at least one weekday.',
  )
  const denied = p.denied ?? []
  ensure(
    Array.isArray(denied) && denied.every((x) => allowed.includes(x)),
    'Choose actions available for this role.',
  )
  return {
    from,
    until,
    start,
    end,
    days: [...new Set(days)],
    denied: [...new Set(denied)],
    department: p.department ? choice(p.department, [job.department]) : '',
    site: p.site ? choice(p.site, [job.site]) : '',
  }
}
export function saveStaff({ a, db, day, rows, add, find, roleCommands }, editing) {
  const existing = editing ? find('staff') : null
  const self = existing?.role === 'Employee'
  if (existing) {
    ensure(existing.branch === branchKey(db), 'Use the employee’s branch.')
    ensure(a.version === (existing.accessVersion || 0), 'Access changed. Reopen this account.')
    ensure(!existing.employee || existing.employee === a.employee, 'Accounts cannot move between employees.')
  }
  const active = choice(a.state, ['Active', 'Disabled']) === 'Active'
  const note = required(a.note)
  const employee = required(a.employee)
  const { person, job, issue } = hrIdentity(db, employee, day)
  ensure(!issue, issue)
  ensure(
    !rows('staff').some(
      (x) =>
        x !== existing &&
        x.employee === employee &&
        (self ? x.role === 'Employee' && x.active : x.role !== 'Employee'),
    ),
    'This employee already has an account. Edit it in Settings.',
  )
  const login = existing?.login || 'staff-' + required(a.login).toLowerCase()
  ensure(
    /^staff-[a-z0-9-]{2,24}$/.test(login) && !rows('staff').some((x) => x !== existing && x.login === login),
    'Choose a unique username of 2–24 letters, numbers or hyphens.',
  )
  const role = choice(a.role, self ? ['Employee'] : erpRoles)
  const readOnly = choice(a.mode, ['View only', 'Read and write']) === 'View only'
  const policy = rules(a.policy, job, roleCommands(role))
  const data = {
    login,
    employee,
    name: person.name,
    branch: branchKey(db),
    active,
    role,
    readOnly,
    policy,
    accessVersion: (existing?.accessVersion || 0) + 1,
  }
  const previous = existing
    ? { role: existing.role, active: existing.active, readOnly: existing.readOnly, policy: existing.policy }
    : null
  const entry = existing ? Object.assign(existing, data) : add('staff', data, 'USR')
  add(
    'staffPermission',
    {
      account: entry.id,
      employee,
      login,
      previous,
      role,
      active,
      readOnly,
      policy,
      note,
      version: data.accessVersion,
    },
    'ACL',
  )
  return entry
}
