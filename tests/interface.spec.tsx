import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { DataGrid } from '../src/components/tables/DataGrid'
import { useTablePreferences } from '../src/stores/tablePreferences'
import { credentials } from '../src/features/auth/schemas/login'
import { decide } from '../src/app/router/policy'
import { Recovery } from '../src/components/feedback/Recovery'
import { load } from '../src/services/storage/workspace'
import { workspaceKey } from '../src/services/storage/browser'
import Login from '../src/features/auth/index'
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  useTablePreferences.setState({ hidden: {} })
})
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
describe('protected routes', () => {
  it('preserves intended destinations for manager settings', () => {
    expect(decide('erp', '#settings/access', false, false, '')).toEqual({
      type: 'redirect',
      to: '/login/?next=access',
    })
    expect(decide('erp', '#settings/seasons', false, false, '')).toEqual({
      type: 'redirect',
      to: '/login/?next=seasons',
    })
    expect(decide('account', '', false, false, '')).toEqual({ type: 'redirect', to: '/login/' })
    expect(decide('erp', '#payroll', true, false, '').type).toBe('denied')
    expect(decide('store', '#cart', false, false, '').type).toBe('allow')
    expect(decide('login', '', true, true, '/erp/#payroll')).toEqual({
      type: 'redirect',
      to: '/erp/#payroll',
    })
  })
  it('validates login fields and preserves password case', async () => {
    expect(credentials.parse({ username: ' HR ', password: 'Demo123' })).toEqual({
      username: 'hr',
      password: 'Demo123',
    })
    render(<Login />)
    click('Sign in')
    await screen.findByText('Enter your username.')
    expect(screen.getByLabelText('Username').getAttribute('aria-invalid')).toBe('true')
    click('Show password')
    expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text')
  })
  it('leaves original data in place on malformed input and allows recovery', () => {
    localStorage.setItem(workspaceKey, 'broken JSON')
    expect(() => load()).toThrow()
    expect(localStorage.getItem(workspaceKey)).toBe('broken JSON')
    const rescue = vi.fn()
    function Failed(): never {
      throw Error('Test failed load')
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <Recovery recover={rescue}>
        <Failed />
      </Recovery>,
    )
    click('Export original browser data')
    expect(rescue).toHaveBeenCalledOnce()
  })
})
describe('reusable data grid', () => {
  const rows = [
    ['S3', 'Rs. 10,000'],
    ['S1', 'Rs. 1,200'],
    ['S2', 'Rs. 300'],
  ]
  const table = (download = vi.fn()) => (
    <DataGrid
      cols={['Code', 'Price']}
      rows={rows}
      draw={(row) => row}
      pageSize={2}
      csv={(row) => row}
      download={download}
    />
  )
  it('sorts numeric LKR values, pages, searches and exports only checked rows', () => {
    const download = vi.fn()
    render(table(download))
    const grid = within(screen.getByRole('table'))
    click('Price')
    expect(grid.getAllByRole('row')[1]?.textContent).toContain('S2')
    click('Next page')
    expect(grid.getByText('S3')).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 's1' } })
    click('View')
    click('Select rows')
    fireEvent.click(within(grid.getByRole('row', { name: /S1/ })).getByRole('checkbox'))
    click('CSV (1)')
    expect(download).toHaveBeenCalledWith('HMTP', [['Code', 'Price'], rows[1]])
  })
  it('persists only column preferences across mounts and resets without losing data', () => {
    const view = render(table())
    click('View')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Price' }))
    view.unmount()
    render(table())
    expect(screen.queryByText('Price')).toBeNull()
    click('View')
    click('Reset view')
    expect(screen.getByRole('columnheader', { name: 'Price' })).toBeTruthy()
  })
})
