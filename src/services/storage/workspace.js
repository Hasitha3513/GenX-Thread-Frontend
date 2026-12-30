import { device, workspaceKey as key } from './browser.js'
import { dateKey, upgrade, seed, needsInitialTeam, transact } from '../../commerce/workspace.js'
export const persist = (root) => device.write(key, JSON.stringify(root))
export function load() {
  const data = device.read(key)
  const db = data ? upgrade(JSON.parse(data)) : seed()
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
  if (!data) persist(db)
  return db
}
