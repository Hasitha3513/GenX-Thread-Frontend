import { load } from '../storage/workspace.js'
import { currentBranch, tab } from '../storage/browser.js'
import {
  atBranch,
  staff,
  profile,
  staffStatus,
  loginScope as scopeOf,
  matchesDemo,
} from '../../commerce/workspace.js'
export function credentialsMatch(id, password) {
  return (
    matchesDemo(id, password) ||
    (password === 'Demo123' &&
      (Object.hasOwn(agentProfiles(), id) || employeeProfiles().some((x) => x.login === id)))
  )
}
export const clearScope = () => tab.remove(staffScope)
const session = 'hmtp:session'
const staffScope = 'hmtp:staff-scope'
function activeDB() {
  return atBranch(load(), currentBranch())
}
export function changeBranch(id) {
  tab.write('hmtp:branch', id)
  location.reload()
}
export function buyerProfiles() {
  return activeDB().customers.filter((c) => c.id.startsWith('CUS-'))
}
export function agentProfiles() {
  return Object.fromEntries(
    activeDB()
      .agents.filter((x) => x.active)
      .map((x) => [x.id, { role: 'Agent', name: x.name }]),
  )
}
export function employeeProfiles() {
  const db = activeDB()
  return (db.ops || []).filter((x) => x.kind === 'staff' && staffStatus(db, x) === 'Active')
}
export function readSession() {
  const id = tab.read(session)
  if (id?.startsWith('staff-')) {
    const x = employeeProfiles().find((o) => o.login === id)
    return x && x.branch === currentBranch() && tab.read(staffScope) === scopeOf(x)
      ? {
          id,
          role: x.role,
          name: x.name,
          readOnly: x.readOnly,
          scope: scopeOf(x),
          employee: x.employee,
          denied: x.policy?.denied || [],
        }
      : null
  }
  if (Object.hasOwn(profile, id)) return { id, role: profile[id].role, name: profile[id].name }
  if (id?.startsWith('CUS-')) {
    const person = activeDB().customers.find((c) => c.id === id)
    return person ? { id, role: 'Customer', name: person.name } : null
  }
  if (id?.startsWith('agent')) {
    const a = agentProfiles()[id]
    return a ? { id, ...a } : null
  }
  if (id?.startsWith('google-')) return { id, role: 'Customer', name: 'Google customer' }
  return null
}
export function signOut() {
  tab.remove(session)
  tab.remove(staffScope)
  location.assign('/login/')
}
export function staffLanding(user) {
  if (['Manager', 'Accounts'].includes(user?.role) && new URLSearchParams(location.search).get('next') === 'subscription')
    return '/erp/#subscription'
  if (user?.role === 'HR') return '/erp/#payroll'
  if (user?.role === 'Manager' && new URLSearchParams(location.search).get('next') === 'access')
    return '/erp/#settings/access'
  return user?.role === 'Manager' && new URLSearchParams(location.search).get('next') === 'seasons'
    ? '/erp/#settings/seasons'
    : '/erp/'
}
export function signIn(id) {
  if (id.startsWith('staff-')) {
    const employee = employeeProfiles().find((x) => x.login === id)
    if (!employee || employee.branch !== currentBranch()) return
    tab.write(staffScope, scopeOf(employee))
  } else tab.remove(staffScope)
  tab.write(session, id)
  const requested = new URLSearchParams(location.search).get('request')
  if (requested && !staff(readSession())) {
    location.replace('/store/?request=' + encodeURIComponent(requested))
    return
  }
  location.replace(
    staff(readSession())
      ? staffLanding(readSession())
      : new URLSearchParams(location.search).get('next') === 'checkout'
        ? '/store/#checkout'
        : '/account/',
  )
}
