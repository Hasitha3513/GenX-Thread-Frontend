import { it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAccessDraft, accessWindowIssue } from '../src/features/staff-access'
it('rechecks assignment and resets permissions when the role changes', () => {
  const { result, unmount } = renderHook(() => useAccessDraft(undefined, 'EMP-1', ['Wed']))
  act(() => {
    result.current.update({ department: 'Warehouse', denied: ['customer'] })
    result.current.view(false)
  })
  act(() => {
    result.current.assign('HR')
    result.current.pick('EMP-2')
  })
  expect(result.current.command('Rotation')).toMatchObject({
    role: 'HR',
    employee: 'EMP-2',
    mode: 'View only',
    policy: { department: '', denied: [] },
  })
  unmount()
})
it('supports overnight access and rejects incomplete ranges and empty days', () => {
  const draft = { start: '20:00', end: '02:00', from: '', until: '', days: ['Mon'] }
  expect(accessWindowIssue(draft)).toBe('')
  expect(accessWindowIssue({ ...draft, end: '' })).toMatch(/both shift times/)
  expect(accessWindowIssue({ ...draft, days: [] })).toMatch(/workday/)
})
