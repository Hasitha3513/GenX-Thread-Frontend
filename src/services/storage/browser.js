// Resolve storage at use time. Static catalogue rendering never accesses a browser.
export const device = {
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
  remove: (key) => localStorage.removeItem(key),
  writable: () => typeof localStorage.setItem === 'function',
}
export const tab = {
  read: (key) => sessionStorage.getItem(key),
  write: (key, value) => sessionStorage.setItem(key, value),
  remove: (key) => sessionStorage.removeItem(key),
}
export const workspaceKey = 'hmtp:commerce:1'
export const currentBranch = () => tab.read('hmtp:branch') || 'HQ'
export const storedWorkspace = () => JSON.parse(device.read(workspaceKey) || 'null')
// Read-only catalogue consumers must never create the demo ledger.
export function catalogueBranch() {
  const root = storedWorkspace(),
    branch = currentBranch()
  return branch === 'HQ' ? root : root?.branches?.find((x) => x.branchId === branch)
}
