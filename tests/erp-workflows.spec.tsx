import { afterEach, it, vi, expect, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { z } from 'zod'
import type { Session } from '../src/app/providers/session'
import { createClient } from '../src/services/api/client'
import { Submit } from '../src/app/workflows/common'
import { reportQuery } from '../src/app/workflows/Reports'
import Payroll from '../src/app/workflows/Payroll'
import Delivery from '../src/app/workflows/Delivery'
import Subscription from '../src/app/workflows/Subscription'

const id = '00000000-0000-4000-8000-000000000111'
const staff = '00000000-0000-4000-8000-000000000222'
const today = '2026-02-28'
const period = '2026-02'
const post = vi.fn()
function branch(actions: string[], routes: Record<string, unknown> = {}, role = 'Manager') {
  const client = createClient({
    base: '/api/',
    transport: async (url, options) => {
      const path = new URL(String(url)).pathname.split('/v1/')[1] ?? 'missing'
      if (options?.method === 'POST') {
        post(path, JSON.parse(String(options.body)), new Headers(options.headers))
        return Response.json({ id, version: 3 })
      }
      if (!Object.hasOwn(routes, path)) return Response.json({ code: 'FORBIDDEN' }, { status: 403 })
      return Response.json(routes[path])
    },
  })
  return {
    user: { id, company: 'BILL', branch: 'HQ', role, name: 'Test' },
    readOnly: false,
    actions,
    workspace: { linked: false, frozen: false, subscription: false, reports: true },
    workflows: { day: today, reports: [], agents: [{ id: staff, name: 'Agent' }] },
    branches: [],
    expires: Date.now() + 10000,
    client,
    switchBranch: vi.fn(),
    logout: vi.fn(),
  } as Session
}
beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  post.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('uses the reviewed filters and selection, drops paging for CSV and keeps one snapshot', () => {
  const filters = 'type=sales&q=A%26B&id=x&id=y&limit=10&offset=50'
  const next = new URLSearchParams(reportQuery(filters, 'reviewed', 25))
  const csv = new URLSearchParams(reportQuery(filters, 'reviewed'))
  expect(csv.getAll('id')).toEqual(['x', 'y'])
  expect(csv.get('q')).toBe('A&B')
  expect(csv.has('offset') || csv.has('limit')).toBe(false)
  expect(next.get('offset')).toBe('25')
  expect(next.get('snapshot')).toBe(csv.get('snapshot'))
})
it('accepts only a real CSV response and sends the expected branch', async () => {
  const transport = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(
      new Response('date,total', { headers: { 'content-type': 'text/csv; charset=utf-8' } }),
    )
  const get = createClient({ base: '/api/', transport })
  const request = {
    path: 'v1/branches/HQ/reports.csv?type=sales',
    schema: z.string(),
    csv: true,
    branch: 'HQ',
    signal: new AbortController().signal,
  }
  await expect(get(request)).rejects.toThrow()
  await expect(get(request)).resolves.toBe('date,total')
  expect(new Headers(transport.mock.calls[1]?.[1].headers).get('accept')).toBe('text/csv')
})
it('posts only selected eligible employees with the scoped payroll path', async () => {
  const session = branch(['payRead', 'preparePayroll'], {
    'branches/HQ/payroll/runs': { items: [] },
    'branches/HQ/payroll/eligibility': {
      items: [
        { employee: staff, name: 'Tester', code: 'A1', eligible: true, net: 4200 },
        { employee: id, name: 'Reviewer', code: 'B1', eligible: false, reason: 'OWN_PAYROLL' },
      ],
    },
  })
  render(<Payroll session={session} />)
  fireEvent.click(screen.getByText('Eligibility'))
  expect(((await screen.findByLabelText('Include B1')) as HTMLInputElement).disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Include A1'))
  fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Confirmed fixtures' } })
  fireEvent.click(screen.getByRole('button', { name: 'Prepare payroll' }))
  await waitFor(() => expect(post).toHaveBeenCalledOnce())
  expect(post.mock.calls[0]?.[0]).toBe('branches/HQ/payroll/runs')
  expect(post.mock.calls[0]?.[1]).toEqual({
    period,
    employees: [staff],
    confirm: true,
    note: 'Confirmed fixtures',
  })
})
it('submits delivery version zero with an agent from the current branch', async () => {
  const session = branch(['assignAgent'], {
    'finance/dispatchQueue': { items: [{ id, version: 0, address: 'Fixture', total: 100 }] },
  })
  render(<Delivery session={session} />)
  fireEvent.click(await screen.findByText('Open'))
  fireEvent.change(screen.getByRole('combobox', { name: /Delivery agent/ }), { target: { value: staff } })
  fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'North' } })
  fireEvent.click(screen.getByRole('button', { name: 'Assign delivery' }))
  await waitFor(() => expect(post).toHaveBeenCalledOnce())
  expect(post.mock.calls[0]?.[1]).toEqual({ id, version: 0, agent: staff, area: 'North', capacity: 1 })
  expect(post.mock.calls[0]?.[2].get('X-Expected-Branch')).toBe('HQ')
})
function ownerContract() {
  return {
    role: 'owner',
    mode: 'sandbox',
    today,
    book: {
      revision: 7,
      group: 'G',
      currency: 'LKR',
      plan: 'Test',
      payer: null,
      bills: [],
      events: [],
      assignments: [],
    },
    eligibleSeats: 5,
    recurringMinor: 500000,
    rates: {},
    estimate: {},
    entitlements: { seats: 5, reports: false },
    balances: [],
  }
}
it('pins subscription changes to the book revision and server day and hides payments from the owner', async () => {
  const view = ownerContract()
  const session = branch(['ownSubscription'], { 'company/subscription': view })

  render(<Subscription session={session} />)
  const authorize = await screen.findByRole('button', { name: 'Authorize billing account' })
  expect(screen.queryByText(/Enable reports/)).toBeNull()
  fireEvent.change(screen.getByLabelText(/Maximum payment/), { target: { value: '6000.25' } })
  fireEvent.change(screen.getByLabelText(/Expiry/), { target: { value: '2026-03-30' } })
  fireEvent.click(authorize)
  await waitFor(() => expect(post).toHaveBeenCalledOnce())
  expect(post.mock.calls[0]?.[1]).toEqual({
    revision: 7,
    day: today,
    command: { type: 'payer', enabled: true, expires: '2026-03-30', limit: 600025 },
  })
})
it('never posts while frozen and reuses payload and request key after an uncertain outcome', async () => {
  const session = branch(['paySalaries'])
  const submit = {
    path: 'v1/finance/payPayroll',
    title: 'Post payment',
    body: () => ({ amount: 120 }),
    done: vi.fn(),
  }
  const transport = vi
    .fn()
    .mockRejectedValueOnce(Error('timeout'))
    .mockResolvedValueOnce(Response.json({ id }))
  const { rerender } = render(<Submit session={{ ...session, readOnly: true }} {...submit} />)
  expect(screen.queryByRole('button')).toBeNull()
  rerender(
    <Submit session={{ ...session, client: createClient({ base: '/api/', transport }) }} {...submit} />,
  )
  fireEvent.click(screen.getByRole('button'))
  fireEvent.click(await screen.findByRole('button', { name: /Retry same request/ }))
  await waitFor(() => expect(submit.done).toHaveBeenCalledOnce())
  const [first, retry] = transport.mock.calls
  expect(first?.[1].headers['Idempotency-Key']).toBeTruthy()
  expect(first?.[1].headers).toEqual(retry?.[1].headers)
  expect(first?.[1].body).toBe(retry?.[1].body)
})

it('allows a new appointment when the previous mandate has expired', async () => {
  const data = ownerContract()
  const owner = branch(['ownSubscription'], {
    'company/subscription': { ...data, book: { ...data.book, payer: { expires: today, limit: 100 } } },
  })
  render(<Subscription session={owner} />)
  await screen.findByRole('button', { name: 'Authorize billing account' })
  expect(screen.queryByRole('button', { name: 'Revoke payer access' })).toBeNull()
})
it('prevents the reviewer from releasing the salary payment', async () => {
  const row = {
    id,
    period,
    status: 'Approved',
    prepared: staff,
    reviewer: id,
    net: 8000,
    version: 2,
    cost: 9200,
  }
  const path = 'branches/HQ/payroll/runs'
  const session = branch(['payRead', 'paySalaries'], {
    [path]: { items: [row] },
    [path + '/' + id]: { ...row, lines: [] },
  })
  render(<Payroll session={session} />)
  fireEvent.click(await screen.findByText('Inspect run'))
  await screen.findByText(/Another payer/)
  expect(screen.queryByRole('button', { name: /Pay net/ })).toBeNull()
  expect(post).not.toHaveBeenCalled()
})
it('restricts agent navigation to personal stops and earnings', async () => {
  const session = branch(['viewStops', 'runStop'], { 'me/stops': { items: [] } }, 'Agent')
  render(<Delivery session={session} />)
  await screen.findByText('No records found.')
  expect(screen.queryByText(/Dispatch queue/)).toBeNull()
  expect(screen.queryByText(/Cash handovers/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Earnings' })).toBeTruthy()
})
