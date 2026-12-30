import { currentBranch, device } from './browser'
import { readSession } from '../auth/session'
import { dateKey, branches, profile } from '../../commerce/workspace'
import { load } from './workspace'
import {
  subscription,
  member,
  begin,
  history,
  change,
  type Book,
  type Command,
} from '../../domain/rules/subscription'

export const storageKey = 'genx:tread:HMTP:G1:subscription:1'
const notice = 'genx:subscription-change'
export function readBook() {
  const stored = device.read(storageKey)
  const today = dateKey()
  return stored === null ? begin(today) : history(subscription.parse(JSON.parse(stored)), today)
}
type Roster = { ops?: { kind: string; role?: string; employee?: string; active?: boolean; login?: string }[] }
// This is a quote input, not an HR export. Ignore shift times and exclude employee portals.
export function inventorySeats(workspace: Roster) {
  const desks = Object.values(profile).filter((user) => user.role !== 'Customer').length
  const employees = new Set<string>()
  for (const branch of branches(workspace) as Roster[]) {
    for (const row of branch.ops || []) {
      if (
        row.kind === 'staff' &&
        row.active &&
        row.employee &&
        row.login &&
        ['HR', 'Sales', 'Inventory', 'Accounts'].includes(row.role || '')
      )
        employees.add(row.employee)
    }
  }
  return desks + employees.size
}
export function watchBook(refresh: () => void) {
  const update = (event: StorageEvent) => {
    if (!event.key || event.key === storageKey) refresh()
  }
  window.addEventListener('storage', update)
  window.addEventListener(notice, refresh)
  window.addEventListener('focus', refresh)
  const tick = window.setInterval(refresh, 60000)
  return () => {
    window.removeEventListener('storage', update)
    window.removeEventListener(notice, refresh)
    window.removeEventListener('focus', refresh)
    window.clearInterval(tick)
  }
}

// Anchor the synthetic opening period on the first authorized visit. Only a
// completed local month can introduce another snapshot. No network writes.
export async function persistPeriods() {
  const persist = () => {
    const user = readSession()
    const prior = device.read(storageKey)
    const book = readBook()
    if (!member(user, currentBranch(), book, dateKey())) return
    if (prior === null || subscription.parse(JSON.parse(prior)).bills.length !== book.bills.length) {
      device.write(storageKey, JSON.stringify(book))
    }
  }
  if (navigator.locks) await navigator.locks.request(storageKey, persist)
  else persist()
}

export async function storeChange(expected: Book, command: Command) {
  const write = () => {
    const user = readSession()
    if (!user) throw Error('Sign in again.')
    const actual = readBook()
    if (actual.revision !== expected.revision || expected.bills[0]?.id !== actual.bills[0]?.id)
      throw Error('Subscription changed. Review the updated details.')
    if (command.type === 'seats' && inventorySeats(load()) !== command.count)
      throw Error('Seat count changed. Review the new quote.')
    const next = change(actual, user, currentBranch(), command, dateKey())
    device.write(storageKey, JSON.stringify(next))
    window.dispatchEvent(new Event(notice))
  }
  if (navigator.locks) await navigator.locks.request(storageKey, write)
  else write()
}
