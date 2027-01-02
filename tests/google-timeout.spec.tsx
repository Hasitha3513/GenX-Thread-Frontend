import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryProvider } from '../src/app/providers/query'
import GoogleIdentity from '../src/features/auth/GoogleIdentity'
import { GoogleButton } from '../src/features/auth/Google'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('announces a pending Google profile check and allows retry after timeout', async () => {
  const deadline = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
  const error = vi.fn()
  vi.stubGlobal('google', {
    accounts: {
      oauth2: {
        initTokenClient: ({ callback }: { callback: (value: { access_token: string }) => void }) => ({
          requestAccessToken: () => callback({ access_token: 'test-only' }),
        }),
      },
    },
  })
  vi.stubGlobal(
    'fetch',
    (_url: URL, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('Timed out')))
      }),
  )
  render(
    <QueryProvider>
      <GoogleIdentity clientId="test" error={error} Button={GoogleButton} />
    </QueryProvider>,
  )
  const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
  if (!script) throw Error('Missing identity loader')
  fireEvent.load(script)
  const button = screen.getByRole('button', { name: 'Continue with Google' })
  fireEvent.click(button)
  await screen.findByText('Checking Google account…')
  expect(button.hasAttribute('disabled')).toBe(true)
  expect(timeout).toHaveBeenCalledWith(15000)
  deadline.abort()
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
  expect(error).toHaveBeenCalledWith(expect.stringContaining('Please try again'))
  expect(sessionStorage.getItem('hmtp:session')).toBeNull()
})

it('recovers from a provider startup exception and ignores a superseded popup error', () => {
  const error = vi.fn()
  let previousFailure = () => {}
  const initTokenClient = vi.fn(({ error_callback }: { error_callback: () => void }) => {
    previousFailure = error_callback
    return { requestAccessToken: () => {} }
  })
  vi.stubGlobal('google', { accounts: { oauth2: { initTokenClient } } })
  render(
    <QueryProvider>
      <GoogleIdentity clientId="test" error={error} Button={GoogleButton} />
    </QueryProvider>,
  )
  const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
  if (!script) throw Error('Missing identity loader')
  fireEvent.load(script)
  const button = screen.getByRole('button', { name: 'Continue with Google' })
  fireEvent.click(button)
  const stale = previousFailure
  fireEvent.click(button)
  stale()
  expect(error).toHaveBeenLastCalledWith('')
  initTokenClient.mockImplementationOnce(() => {
    throw Error('provider unavailable')
  })
  fireEvent.click(button)
  expect(error).toHaveBeenLastCalledWith(expect.stringContaining('Please try again'))
  expect(button.hasAttribute('disabled')).toBe(false)
  expect(sessionStorage.getItem('hmtp:session')).toBeNull()
})
