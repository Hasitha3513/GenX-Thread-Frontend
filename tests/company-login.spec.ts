import { it, expect } from 'vitest'
import { resolveCompanyLogin } from '../src/domain/rules/companyLogin'
import { decide } from '../src/app/router/policy'

it('binds a typed employee login to the one published tenant before matching a password', () => {
  expect(resolveCompanyLogin(' ADMIN.hMtP ')).toBe('admin')
  expect(resolveCompanyLogin('staff-maya0042.HMTP')).toBe('staff-maya0042')
  expect(resolveCompanyLogin('agent2.HMTP')).toBe('agent2')
  expect(resolveCompanyLogin('customer')).toBe('customer')
  for (const login of [
    'admin',
    'accounts',
    'admin.ACME',
    'admin..HMTP',
    'admin.HMTP.ACME',
    'admin@hmtp',
    'customer.HMTP',
    'owner.Genex',
    '.HMTP',
    'staff-1.',
    'admin .HMTP',
  ])
    expect(resolveCompanyLogin(login)).toBeNull()
})
it('preserves a signed-out subscription link through the login screen', () => {
  expect(decide('erp', '#subscription', false, false, '')).toEqual({
    type: 'redirect',
    to: '/login/?next=subscription',
  })
  expect(decide('erp', '#subscription', true, false, '').type).toBe('denied')
})
