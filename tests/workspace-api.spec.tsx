import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { environment } from '../src/app/config/environment'
import ApiWorkspace from '../src/app/ApiWorkspace'
import { authenticate } from '../src/app/providers/session'
import { createClient } from '../src/services/api/client'
import { z } from 'zod'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function fixture(frozen = false) {
  let branch = 'HQ'
  const token = 'x'.repeat(43)
  const transport = vi.fn(async (url: URL, options: RequestInit) => {
    const headers = new Headers(options.headers)
    const path = url.pathname.split('/v1/')[1]
    if (path === 'auth/login')
      return Response.json(
        { token, branch, expiresAt: new Date(Date.now() + 3600000).toISOString() },
        { status: 201 },
      )
    if (headers.get('authorization') !== 'Bearer ' + token)
      return Response.json({ code: 'AUTH' }, { status: 401 })
    const user = { company: 'SHOP', branch, role: 'Manager', name: 'Example', id: 'demo-id' }
    if (path === 'me') return Response.json({ user })
    if (path === 'me/branches')
      return Response.json({
        items: [
          { id: 'HQ', name: 'Main' },
          { id: 'B', name: 'Second' },
        ],
        current: branch,
      })
    if (path === 'me/branch') {
      branch = JSON.parse(String(options.body)).branch
      return Response.json({ branch })
    }
    if (path === 'auth/logout') return Response.json({ signedOut: true })
    if (headers.get('X-Expected-Branch') !== branch)
      return Response.json({ code: 'BRANCH_CHANGED' }, { status: 409 })
    if (path === 'me/access')
      return Response.json({
        ...user,
        actions: ['checkAvailability', 'stock'],
        readOnly: false,
        workspace: { linked: false, subscription: false, frozen, reports: false },
      })
    if (path === 'branches/' + branch + '/balances')
      return Response.json({ items: [{ sku: 'Item-' + branch, free: 4 }] })
    return Response.json({ code: 'DENIED' }, { status: 403 })
  })
  vi.stubGlobal('fetch', transport)
  return transport
}
const credentials = { username: 'admin.SHOP', password: 'test-only' }
it('uses server membership and replaces branch records without writing a demo workspace', async () => {
  expect(environment({ VITE_DATA_MODE: 'api' }).mode).toBe('api')
  const transport = fixture()
  const before = { ...localStorage }
  render(
    <MemoryRouter initialEntries={['/login/']}>
      <ApiWorkspace entry="login" />
    </MemoryRouter>,
  )
  expect(screen.queryByText(/try a demo account/i)).toBeNull()
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: credentials.username } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: credentials.password } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByText('Item-HQ')
  expect(screen.queryByText('Customers')).toBeNull()
  fireEvent.change(screen.getByRole('combobox', { name: /Branch/ }), { target: { value: 'B' } })
  await screen.findByText('Item-B')
  expect(screen.queryByText('Item-HQ')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  await screen.findByLabelText('Username')
  expect(transport.mock.calls.some(([u]) => u.pathname.endsWith('/auth/logout'))).toBe(true)
  expect(
    Object.keys(localStorage).filter(
      (k) => k.includes('commerce') || localStorage.getItem(k)?.includes('x'.repeat(43)),
    ),
  ).toEqual(Object.keys(before).filter((k) => k.includes('commerce')))
})
it('rejects stale branch scope and expires a rejected bearer session', async () => {
  const transport = fixture()
  const expired = vi.fn()
  const signal = new AbortController().signal
  const session = await authenticate(credentials, signal, expired)
  const input = { path: 'v1/finance/orders', signal, branch: 'B', schema: z.object({}) }
  await expect(session.client(input)).rejects.toMatchObject({ status: 409 })
  transport.mockResolvedValueOnce(Response.json({ code: 'UNAUTHORIZED' }, { status: 401 }))
  await expect(session.client(input)).rejects.toMatchObject({ status: 401 })
  expect(expired).toHaveBeenCalledOnce()
})
it('keeps one idempotency key on explicit retry and never automatically replays a write', async () => {
  const transport = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ id: 'ok' }))
  const client = createClient({ base: '/api/', transport })
  const request = {
    path: 'v1/finance/receipt',
    method: 'POST' as const,
    body: { amount: 10 },
    branch: 'HQ',
    idempotencyKey: 'test-command',
    signal: new AbortController().signal,
    schema: z.object({ id: z.string() }),
  }
  await expect(client(request)).rejects.toMatchObject({ kind: 'network' })
  expect(transport).toHaveBeenCalledOnce()
  await client(request)
  for (const [, options] of transport.mock.calls)
    expect(options.headers['Idempotency-Key']).toBe('test-command')
})
it('keeps invalid API responses out of local demo storage', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ items: 'bad' })),
  )
  render(
    <MemoryRouter>
      <ApiWorkspace entry="store" />
    </MemoryRouter>,
  )
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
  expect(screen.queryByText(/Sample workspace/)).toBeNull()
})

it('keeps branch reads available while cutover prevents posting', async () => {
  fixture(true)
  const signal = new AbortController().signal
  const session = await authenticate(credentials, signal, vi.fn())
  expect(session.readOnly).toBe(true)
  expect(session.workspace.frozen).toBe(true)
  expect((await session.switchBranch('B')).readOnly).toBe(true)
  await session.logout()
})
