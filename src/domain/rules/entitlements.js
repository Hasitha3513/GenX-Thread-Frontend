// @ts-check
/** @typedef {'route-planning'|'report-builder'|'scheduled-reports'|'supply-planning'} ModuleKey */
/** @typedef {{kind?: string, module?: string, from?: string, enabled?: boolean, id?: string}} Entitlement */
/** @typedef {{ops?: Entitlement[]}} EntitlementWorkspace */
export const optionalModules = Object.freeze({
  'route-planning': 'Route planning',
  'report-builder': 'Report builder',
  'scheduled-reports': 'Scheduled reports',
  'supply-planning': 'Supply scenario planning',
})
/** @type {Record<string, ModuleKey>} */
const pages = { routes: 'route-planning', builder: 'report-builder' }
/** @type {Record<string, ModuleKey>} */
const commands = {
  'Save route': 'route-planning',
  'Save report': 'report-builder',
  'Schedule report': 'scheduled-reports',
  'Run due reports': 'scheduled-reports',
  'Save supply scenario': 'supply-planning',
}
export const todayColombo = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10)
/** @param {EntitlementWorkspace|undefined} db @param {string} module @param {string} [day] */
export function effectiveEntitlement(db, module, day = todayColombo()) {
  return db?.ops?.filter((r) => r.kind === 'moduleEntitlement' && r.module === module && r.from && r.from <= day)
    .sort((a, b) => (b.from ?? '').localeCompare(a.from ?? ''))[0]
}
/** @param {EntitlementWorkspace|undefined} db @param {string} module @param {string} [day] */
export function moduleEnabled(db, module, day) {
  return effectiveEntitlement(db, module, day)?.enabled !== false
}
/** @param {EntitlementWorkspace|undefined} db @param {string} page */
export function pageEntitled(db, page) {
  const module = pages[page]
  return !module || moduleEnabled(db, module)
}
/** @param {EntitlementWorkspace} db @param {string} operation @param {string} day */
export function requireEntitlement(db, operation, day) {
  const module = commands[operation]
  if (module && !moduleEnabled(db, module, day)) throw Error(optionalModules[module] + ' is disabled at this branch.')
}
