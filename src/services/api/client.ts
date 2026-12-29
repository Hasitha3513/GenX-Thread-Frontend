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
type Request<T> = { path: string; schema: ZodType<T>; signal: AbortSignal } & (
  | { method?: 'GET'; body?: never }
  | { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: Json }
)
export function createClient({ base, token, onUnauthorized, transport = fetch }: Options) {
  const root = new URL(base.endsWith('/') ? base : base + '/', location.origin)
  if (
    root.username ||
    root.password ||
    root.search ||
    root.hash ||
    (root.protocol !== 'https:' && root.origin !== location.origin)
  )
    throw new ApiError('configuration')
  return async function request<T>({ path, schema, method = 'GET', body, signal }: Request<T>): Promise<T> {
    const url = new URL(path, root)
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.username || url.password)
      throw new ApiError('configuration')
    const headers: Record<string, string> = { Accept: 'application/json' }
    const credential = token?.()
    if (credential) headers.Authorization = 'Bearer ' + credential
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
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new ApiError(signal.aborted ? 'aborted' : 'network')
    }
    if (!response.ok) {
      if (response.status === 401) onUnauthorized?.()
      throw new ApiError('http', response.status)
    }
    try {
      const raw: unknown = response.status === 204 ? undefined : await response.json()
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
