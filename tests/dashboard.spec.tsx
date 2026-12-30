import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { it, expect, afterEach, vi } from 'vitest'
import { useDashboard, DashboardOptions, shortcut } from '../src/features/dashboard'
import { dashboardKey, readDashboard } from '../src/services/storage/dashboard'
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  vi.restoreAllMocks()
})
function Example({ user = 'admin', finance = true }) {
  const controls = useDashboard(user, finance)
  return (
    <>
      <DashboardOptions controls={controls} />
      {controls.visible('summary') && <p>Overview tiles</p>}
    </>
  )
}
it('keeps preferences per branch and user, restoring defaults without granting finance', () => {
  render(<Example />)
  fireEvent.click(screen.getByLabelText('Summary cards'))
  expect(screen.queryByText('Overview tiles')).toBeNull()
  cleanup()
  render(<Example />)
  expect(screen.queryByText('Overview tiles')).toBeNull()
  cleanup()
  render(<Example user="sales" finance={false} />)
  expect(screen.queryByText('Overview tiles')).toBeTruthy()
  expect(screen.queryByLabelText('Cash flow')).toBeNull()
  cleanup()
  sessionStorage.setItem('hmtp:branch', 'B-2')
  expect(readDashboard(dashboardKey('admin')).hidden).toEqual([])
  sessionStorage.clear()
  render(<Example />)
  fireEvent.click(screen.getByText('Reset layout'))
  expect(screen.queryByText('Overview tiles')).toBeTruthy()
  expect(readDashboard(dashboardKey('admin')).hidden).toEqual([])
})
it('uses defaults on invalid storage, leaves existing data intact and reports quota errors', () => {
  const key = dashboardKey('admin')
  localStorage.setItem(key, '{broken')
  render(<Example />)
  expect(screen.queryByText('Overview tiles')).toBeTruthy()
  expect(localStorage.getItem(key)).toEqual('{broken')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error('Quota')
  })
  fireEvent.click(screen.getByLabelText('Summary cards'))
  expect(screen.getByRole('status').textContent).toContain('could not be saved')
  expect(localStorage.getItem(key)).toEqual('{broken')
})
it('allows only visible routes, avoids key repeats, modifiers and active editors', () => {
  const event = {
    key: 'p',
    altKey: true,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    defaultPrevented: false,
    isComposing: false,
    repeat: false,
  }
  expect(shortcut(event, false, false)).toBeNull()
  expect(shortcut(event, true, false)).toBe('pos')
  expect(shortcut({ ...event, key: 'n' }, false, false)).toBe('notifications')
  expect(shortcut(event, true, true)).toBeNull()
  for (const field of ['repeat', 'defaultPrevented', 'isComposing', 'ctrlKey', 'metaKey', 'shiftKey'])
    expect(shortcut({ ...event, [field]: true }, true, false)).toBeNull()
  expect(shortcut({ ...event, key: 'K', ctrlKey: true, altKey: false }, false, false)).toBe('search')
})
