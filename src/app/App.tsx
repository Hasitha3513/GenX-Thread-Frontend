import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { config } from './config/environment'
import { decide, type Entry } from './router/policy'
import { Recovery } from '@/components/feedback/Recovery'
import { Loading } from '@/components/feedback/Loading'
import { Provider } from '@/commerce/context'
import { staff } from '@/commerce/workspace'
import { readSession, signOut, staffLanding } from '@/services/auth/session'
import { workspaceKey, device } from '@/services/storage/browser'
import { save } from '@/services/storage/download'

const Login = lazy(() => import('@/features/auth/index'))
const ERP = lazy(() => import('@/commerce/erp/ERP'))
const Store = lazy(() => import('@/commerce/Store'))
const Queries = lazy(() => import('./providers/query').then((module) => ({ default: module.QueryProvider })))
function Redirect({ to }: { to: string }) {
  useEffect(() => window.location.replace(to), [to])
  return <Loading />
}
function Gate({ entry }: { entry: Entry }) {
  const { hash } = useLocation()
  const env = config()
  const user = readSession()
  const decision = decide(entry, hash, !!user, !!staff(user), staffLanding(user))
  if (decision.type === 'redirect') return <Redirect to={decision.to} />
  if (decision.type === 'denied')
    return (
      <main className="empty">
        <h1>Staff sign-in required</h1>
        <a href="/account/" className="btn">
          My account
        </a>
        <button className="btn gold" onClick={signOut}>
          Switch accounts
        </button>
      </main>
    )
  if (entry === 'login')
    return env.googleClientId ? (
      <Queries>
        <Login />
      </Queries>
    ) : (
      <Login />
    )
  return <Provider>{entry === 'erp' ? <ERP /> : <Store account={entry === 'account'} />}</Provider>
}
export function WorkspaceRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        {(['login', 'account', 'erp', 'store'] as const).map((entry) => (
          <Route key={entry} path={'/' + entry + '/*'} element={<Gate entry={entry} />} />
        ))}
        <Route
          path="*"
          element={
            <main className="empty">
              <h1>Page unavailable</h1>
              <a href="/">HMTP home</a>
            </main>
          }
        />
      </Routes>
    </Suspense>
  )
}
function recover() {
  const raw = device.read(workspaceKey)
  if (!raw) throw Error('No saved data')
  save(raw, 'HMTP-raw-recovery.json')
}
export function App() {
  return (
    <Recovery recover={recover}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <WorkspaceRoutes />
      </BrowserRouter>
    </Recovery>
  )
}
