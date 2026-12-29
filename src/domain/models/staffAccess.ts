export type Role = 'Sales' | 'Inventory' | 'Accounts' | 'HR' | 'Employee'
export type Assignment = { site: string; department: string }
export type AccessPolicy = Assignment & {
  from: string
  until: string
  start: string
  end: string
  days: string[]
  denied: string[]
}
export type StaffAccount = {
  id: string
  login: string
  employee?: string
  active: boolean
  role: Role
  accessVersion?: number
  readOnly: boolean
  policy?: Partial<AccessPolicy>
}
export type AccessCommand = {
  type: 'operation'
  op: 'Add employee login' | 'Change employee access'
  id?: string
  version: number
  employee: string
  login: string
  role: Role
  state: 'Active' | 'Disabled'
  mode: 'View only' | 'Read and write'
  policy: AccessPolicy
  note: string
}
