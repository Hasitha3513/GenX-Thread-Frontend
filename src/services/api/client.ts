import type { ZodType } from 'zod'
export type Failure = 'aborted' | 'network' | 'http' | 'invalid-response' | 'configuration'
export class ApiError extends Error {
  constructor(
    readonly kind: Failure,
    readonly status?: number,
  ) {
    super(status ? 'Request failed (' + status + ')' : 'Request failed (' + kind + ')')
    this.name = 'ApiError'
  }
}
type Json = null | string | boolean | number | Json[] | { [key: string]: Json }
type Options = {
  base: string
  token?: () => string | undefined
  onUnauthorized?: () => void
  transport?: typeof fetch
}
type Request<T> = {
  path: string
  schema: ZodType<T>
  csv?: boolean
  signal: AbortSignal
  branch?: string
} & (
  | { method?: 'GET'; body?: never }
  | { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: Json; idempotencyKey?: string }
)
function parseUrl(value: string, base: string | URL) {
  try {
    return new URL(value, base)
  } catch {
    throw new ApiError('configuration')
  }
}
export function resolveApiBase(value: string) {
  const base = value.trim()
  if (!/^(?:\/(?!\/)|https?:\/\/[^/])/i.test(base) || /[\s\\?#]/.test(base))
    throw new ApiError('configuration')
  const root = parseUrl(base, location.origin)
  if (
    root.pathname.startsWith('//') ||
    root.username ||
    root.password ||
    (root.protocol !== 'https:' && root.origin !== location.origin)
  )
    throw new ApiError('configuration')
  if (!root.pathname.endsWith('/')) root.pathname += '/'
  return root
}
export function createClient({ base, token, onUnauthorized, transport = fetch }: Options) {
  const root = resolveApiBase(base)
  return async function request<T>(input: Request<T>): Promise<T> {
    const { path, schema, method = 'GET', body, signal } = input
    if (signal.aborted) throw new ApiError('aborted')
    const url = parseUrl(path, root)
    if (
      url.origin !== root.origin ||
      !url.pathname.startsWith(root.pathname) ||
      url.username ||
      url.password ||
      path.includes('#')
    )
      throw new ApiError('configuration')
    const headers: Record<string, string> = { Accept: input.csv ? 'text/csv' : 'application/json' }
    if (input.branch) headers['X-Expected-Branch'] = input.branch
    if ('idempotencyKey' in input && input.idempotencyKey) headers['Idempotency-Key'] = input.idempotencyKey
    let payload: string | undefined
    try {
      payload = JSON.stringify(body)
      const credential = token?.()
      if (credential) headers.Authorization = 'Bearer ' + credential
    } catch {
      throw new ApiError('configuration')
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (signal.aborted) throw new ApiError('aborted')
    let response: Response
    try {
      response = await transport(url, {
        signal,
        method,
        headers,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        body: payload,
      })
    } catch {
      throw new ApiError(signal.aborted ? 'aborted' : 'network')
    }
    if (signal.aborted) throw new ApiError('aborted')
    if (!response.ok) {
      if (response.status === 401) onUnauthorized?.()
      throw new ApiError('http', response.status)
    }
    try {
      if (input.csv && response.headers.get('content-type')?.split(';')[0] !== 'text/csv')
        throw new ApiError('invalid-response')
      const raw: unknown = input.csv
        ? await response.text()
        : response.status === 204
          ? undefined
          : await response.json()
      if (signal.aborted) throw new ApiError('aborted')
      const result = schema.safeParse(raw)
      if (!result.success) throw new ApiError('invalid-response')
      return result.data
    } catch {
      throw new ApiError(signal.aborted ? 'aborted' : 'invalid-response')
    }
  }
}
export const retryRead = (attempt: number, error: unknown) =>
  attempt < 1 &&
  error instanceof ApiError &&
  (error.kind === 'network' || (error.kind === 'http' && (error.status ?? 0) >= 500))
