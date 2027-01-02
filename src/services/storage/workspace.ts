import { currentBranch, device, workspaceKey as key } from './browser.js'
import { atBranch, dateKey, upgrade, seed, needsInitialTeam, transact } from '../../commerce/workspace.js'
export const persist = (root: unknown) => device.write(key, JSON.stringify(root))

export class WorkspaceUnavailable extends Error {}

export class MissingBranch extends WorkspaceUnavailable {}
export class InvalidWorkspace extends WorkspaceUnavailable {
  constructor(readonly raw: string) {
    super('Invalid workspace')
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function records(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every((row) => object(row) && typeof row.id === 'string' && row.id.length > 0)
  )
}

const optionalLists = [
  'agents',
  'ops',
  'moves',
  'returns',
  'suppliers',
  'batches',
  'journals',
  'vouchers',
  'taxes',
  'cheques',
  'requests',
]

// Optional legacy collections may be absent. Never replace a present but malformed one.
function decode(raw: string) {
  try {
    const data = JSON.parse(raw)
    if (!object(data)) throw new Error()
    const children = data.branches === undefined ? [] : data.branches
    if (!Array.isArray(children)) throw new Error()
    const seen = new Set(['HQ'])
    for (const branch of [data, ...children]) {
      if (
        !object(branch) ||
        typeof branch.revision !== 'number' ||
        !Number.isSafeInteger(branch.revision) ||
        branch.revision < 0 ||
        !object(branch.settings) ||
        !['products', 'docs', 'customers', 'cash', 'history'].every((k) => records(branch[k])) ||
        !optionalLists.every((k) => branch[k] === undefined || records(branch[k]))
      )
        throw new Error()
      if (branch !== data) {
        if (branch.branches !== undefined && (!Array.isArray(branch.branches) || branch.branches.length))
          throw new Error()
        const id = branch.branchId
        if (typeof id !== 'string' || !id.trim() || seen.has(id)) throw new Error()
        seen.add(id)
      }
    }
    return upgrade(data)
  } catch {
    throw new InvalidWorkspace(raw)
  }
}

function checkBranch(db: ReturnType<typeof upgrade>) {
  if (!atBranch(db, currentBranch())) throw new MissingBranch()
  return db
}

// Storage events and commits must never perform first-run initialization.
export function readExisting() {
  try {
    const raw = device.read(key)
    if (raw !== null) return checkBranch(decode(raw))
  } catch (error) {
    if (error instanceof WorkspaceUnavailable) throw error
    // Leave the original bytes available for recovery.
  }
  throw new WorkspaceUnavailable('Workspace unavailable. Check saved data before continuing.')
}

export async function withWorkspaceLock<T>(write: () => T): Promise<T> {
  if (!navigator.locks) return write()
  // Don't queue a stale form behind another tab's edit.
  return navigator.locks.request(key, { ifAvailable: true }, (lock) => {
    if (!lock) throw Error('Workspace is busy in another tab. Review and try again.')
    return write()
  })
}

export function load() {
  const data = device.read(key)
  const db = checkBranch(data === null ? seed() : decode(data))
  const day = dateKey()
  if (device.writable() && needsInitialTeam(db, day)) {
    const sample = transact(
      db,
      { id: 'admin', role: 'Manager' },
      { type: 'operation', op: 'Create sample team' },
      day,
    ).db
    persist(sample)
    return sample
  }
  if (data === null) persist(db)
  return db
}
