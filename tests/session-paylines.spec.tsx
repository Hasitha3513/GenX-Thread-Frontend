import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it } from 'vitest'
import { PayLines } from '../src/commerce/hr/PayLines'
import { readSession, staffLanding } from '../src/services/auth/session'

afterEach(() => {
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

it('keeps the legacy slip field order, shows zero and omits missing amounts', () => {
  const html = renderToStaticMarkup(<PayLines pay={{ base: 1000, allowance: null, overtime: 0 }} />)
  expect(html).toBe(
    '<div class="hr-lines"><div><span>Basic earnings</span><b>Rs. 1,000</b></div><div><span>Overtime</span><b>Rs. 0</b></div></div>',
  )
})

it('returns only public session fields for demo profiles and ignores inherited keys', () => {
  expect(readSession()).toBeNull()
  sessionStorage.setItem('hmtp:session', 'constructor')
  expect(readSession()).toBeNull()
  sessionStorage.setItem('hmtp:session', 'admin')
  expect(readSession()).toEqual({ id: 'admin', name: 'Store manager', role: 'Manager' })
})

it('preserves role-specific landing pages for requested settings', () => {
  history.replaceState(null, '', '/login/?next=access')
  expect(staffLanding({ role: 'Manager' })).toBe('/erp/#settings/access')
  expect(staffLanding({ role: 'HR' })).toBe('/erp/#payroll')
  expect(staffLanding({ role: 'Accounts' })).toBe('/erp/')
})
