import { useState, lazy, Suspense } from 'react'
import { UserRound } from 'lucide-react'
import { config } from '../../app/config/environment'
import { signIn } from '../../services/auth/session'
const RealGoogle = lazy(() => import('./GoogleIdentity'))
export function GoogleButton({
  start,
  disabled = false,
  demo = false,
}: {
  start: () => void
  disabled?: boolean
  demo?: boolean
}) {
  return (
    <>
      <button type="button" className="btn block" disabled={disabled} onClick={start}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285f4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5 5 0 0 1-2.2 3.34v2.8h3.57c2.1-1.94 3.27-4.8 3.27-8.15z"
          />
          <path
            fill="#34a853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.6l-3.57-2.8c-.98.66-2.23 1.06-3.71 1.06-2.87 0-5.32-1.95-6.2-4.57H2.12v2.86A11 11 0 0 0 12 23z"
          />
          <path fill="#fbbc05" d="M5.8 14.09a6.59 6.59 0 0 1 0-4.18V7.05H2.12a11 11 0 0 0 0 9.9z" />
          <path
            fill="#ea4335"
            d="M12 5.34c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.88 6.05L5.8 9.91C6.68 7.29 9.13 5.34 12 5.34z"
          />
        </svg>
        Continue with Google{demo && ' · Demo'}
      </button>
    </>
  )
}

export function Google({ error }: { error: (message: string) => void }) {
  const [preview, toggle] = useState(false)
  const { googleClientId } = config()
  if (googleClientId)
    return (
      <Suspense fallback={<span role="status">Loading Google…</span>}>
        <RealGoogle clientId={googleClientId} error={error} Button={GoogleButton} />
      </Suspense>
    )
  return (
    <>
      <GoogleButton demo start={() => toggle(!preview)} />
      {preview && (
        <div className="hint">
          <p>Preview a customer session without connecting to Google.</p>
          <button type="button" className="link" onClick={() => signIn('google-preview')}>
            <UserRound /> Use sample Google customer
          </button>
        </div>
      )}
    </>
  )
}
