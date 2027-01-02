import { useEffect, useRef, useState, type ComponentType } from 'react'
import { useMutation } from '@tanstack/react-query'
import { googleProfile } from './api/identity'
import { signIn } from '../../services/auth/session'

type Options = {
  client_id: string
  scope: string
  callback: (data: { access_token?: string }) => void
  error_callback: () => void
}
declare global {
  interface Window {
    google?: {
      accounts: { oauth2: { initTokenClient: (options: Options) => { requestAccessToken: () => void } } }
    }
  }
}
export default function GoogleIdentity({
  clientId,
  error,
  Button,
}: {
  clientId: string
  error: (text: string) => void
  Button: ComponentType<{ disabled: boolean; start: () => void }>
}) {
  const [ready, set] = useState(false)
  const current = useRef<AbortController | null>(null)
  useEffect(() => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => set(true)
    script.onerror = () => error('Google sign-in could not load. Try the demo credentials.')
    document.head.append(script)
    return () => {
      current.current?.abort()
      script.remove()
    }
  }, [error])
  const fail = () => error('Google sign-in was not completed. Please try again.')
  // Do not put a provider token in a query key, mutation variables or browser storage.
  const request = useRef<string>('')
  const identity = useMutation({
    mutationFn: async (signal: AbortSignal) => {
      const token = request.current
      request.current = ''
      const deadline = AbortSignal.timeout(15000)
      return googleProfile(token, AbortSignal.any([signal, deadline]))
    },
    onSuccess: (response, signal) => {
      if (!signal.aborted) signIn('google-' + response.sub)
    },
    onError: (_, signal) => {
      if (!signal.aborted) fail()
    },
  })
  function start() {
    current.current?.abort()
    error('')
    const flow = new AbortController()
    current.current = flow
    const failed = () => {
      if (!flow.signal.aborted) {
        flow.abort()
        fail()
      }
    }
    try {
      const oauth = window.google?.accounts.oauth2
      if (!oauth) return failed()
      oauth
        .initTokenClient({
          client_id: clientId,
          scope: 'openid',
          error_callback: failed,
          callback: (result) => {
            if (flow.signal.aborted) return
            if (!result.access_token) return failed()
            request.current = result.access_token
            identity.mutate(flow.signal)
          },
        })
        .requestAccessToken()
    } catch {
      failed()
    }
  }
  return (
    <>
      <Button start={start} disabled={!ready || identity.isPending} />
      {identity.isPending && <span role="status">Checking Google account…</span>}
    </>
  )
}
