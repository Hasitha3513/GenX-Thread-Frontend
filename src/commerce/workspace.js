// Business entry point for the demo repository. No UI imports.
export { seed, transact, dateKey, staff, profile, matchesDemo } from './domain.js'
export { atBranch, updateBranch, branches } from './suite/management.js'
export { upgrade } from './schema.js'
export { staffStatus, loginScope } from './hr/permissions.js'
export { needsInitialTeam } from './hr/samples.js'
