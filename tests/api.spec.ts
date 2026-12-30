import { workspaceClient } from '../src/app/providers/api'
import { it, expect, vi } from 'vitest'
import { z } from 'zod'
import { createClient, ApiError, retryRead } from '../src/services/api/client'
import { environment } from '../src/app/config/environment'
import { googleProfile } from '../src/features/auth/api/identity'
const contract = { path: 'items', schema: z.object({ id: z.number() }), signal: new AbortController().signal }
it('separates demo data from unconfigured live mode', () => {
  expect(environment({}).mode).toBe('demo')
  expect(() => environment({ VITE_DATA_MODE: 'live' })).toThrow(/no live/)
})
it('sends typed JSON with scoped auth, strips unexpected fields and refuses origin escapes', async () => {
  const transport = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
    Response.json({ id: 1, extra: 42 }),
  )
  const call = createClient({ base: '/api/', transport, token: () => 'test-token' })
  await expect(call({ ...contract, method: 'POST', body: { sku: 2 } })).resolves.toEqual({ id: 1 })
  expect(transport).toHaveBeenCalledWith(
    new URL('/api/items', location.origin),
    expect.objectContaining({
      redirect: 'error',
      credentials: 'omit',
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
    }),
  )
  for (const path of ['../admin', 'https://example.org/'])
    await expect(call({ ...contract, path })).rejects.toMatchObject({ kind: 'configuration' })
  expect(transport).toHaveBeenCalledTimes(1)
})
it('normalizes cancellation, 401 and retryable responses', async () => {
  const onUnauthorized = vi.fn(),
    transport = vi.fn(async () => new Response('', { status: 401 }))
  const call = createClient({ base: '/api', onUnauthorized, transport })
  await expect(call(contract)).rejects.toMatchObject({ status: 401 })
  expect(onUnauthorized).toHaveBeenCalledOnce()
  await expect(call({ ...contract, signal: AbortSignal.abort() })).rejects.toMatchObject({ kind: 'aborted' })
  expect(transport).toHaveBeenCalledOnce()
  expect(retryRead(0, new ApiError('http', 503))).toBe(true)
  expect(retryRead(1, new ApiError('network'))).toBe(false)
  expect(retryRead(0, new ApiError('http', 401))).toBe(false)
})
it('rejects malformed Google profiles without storing tokens', async () => {
  const fetcher = vi.fn(async () => Response.json({ name: 'example' }))
  vi.stubGlobal('fetch', fetcher)
  try {
    await expect(googleProfile('token', contract.signal)).rejects.toMatchObject({ kind: 'invalid-response' })
    fetcher.mockResolvedValueOnce(Response.json({ sub: '42', name: 'example' }))
    await expect(googleProfile('token', contract.signal)).resolves.toEqual({ sub: '42' })
  } finally {
    vi.unstubAllGlobals()
  }
})

it('uses the configured workspace URL independently from Google', async () => {
  vi.stubEnv('VITE_API_BASE_URL', '/test-api/v2')
  try {
    const transport = vi.fn(async (_url: RequestInfo | URL) => Response.json({ id: 5 }))
    expect(await workspaceClient({ transport })(contract)).toEqual({ id: 5 })
    expect(String(transport.mock.calls[0]?.[0])).toBe(location.origin + '/test-api/v2/items')
  } finally {
    vi.unstubAllEnvs()
  }
})
