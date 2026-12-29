import { useState } from 'react'
import type { AccessCommand, AccessPolicy, Role, StaffAccount } from '../../domain/models/staffAccess'

export function useAccessDraft(
  account: StaffAccount | undefined,
  selected: string | undefined,
  weekdays: string[],
) {
  const [id, setEmployee] = useState(account?.employee || selected || '')
  const [role, setRole] = useState<Role>(account?.role || 'Sales')
  const [active, enable] = useState(account?.active ?? true)
  const [readOnly, view] = useState(account?.readOnly ?? true)
  const [login, rename] = useState('')
  const [policy, set] = useState<AccessPolicy>({
    from: '',
    until: '',
    start: '',
    end: '',
    department: '',
    site: '',
    days: weekdays,
    denied: [],
    ...account?.policy,
  })
  const update = (change: Partial<AccessPolicy>) => set((previous) => ({ ...previous, ...change }))
  function pick(employee: string) {
    setEmployee(employee)
    update({ site: '', department: '' })
  }
  function assign(next: Role) {
    setRole(next)
    view(true)
    update({ denied: [] })
  }
  function command(note: string): AccessCommand {
    return {
      type: 'operation',
      op: account ? 'Change employee access' : 'Add employee login',
      employee: id,
      id: account?.id,
      version: account?.accessVersion || 0,
      login,
      role,
      state: active ? 'Active' : 'Disabled',
      mode: readOnly ? 'View only' : 'Read and write',
      policy,
      note,
    }
  }
  return { id, pick, role, assign, active, enable, readOnly, view, login, rename, policy, update, command }
}
