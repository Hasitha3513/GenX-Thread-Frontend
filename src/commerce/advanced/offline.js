import { collectAtDoor } from '../orders.js'
export function conflict(db, user, a) {
  const d = db.docs.find((d) => d.id === a.id)
  if (!d || a.branch !== (db.branchId || 'HQ') || a.operator !== user.id || d.agent !== user.id)
    return 'Assignment changed'
  if (d.offlineReceipt === a.requestId) return 'Already synced'
  if (d.route !== 'On road' || d.status !== 'Ready' || (d.trail || []).length !== a.version)
    return 'Route changed'
  if (collectAtDoor(d) !== Number(a.collected)) return 'Balance changed'
  return ''
}
export function queued(db, user, d, data, key) {
  return {
    ...data,
    type: 'route',
    step: 'Deliver',
    id: d.id,
    operator: user.id,
    branch: db.branchId || 'HQ',
    version: d.trail?.length || 0,
    offline: true,
    requestId: key,
  }
}
