import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { config } from './config/environment'
import { decide, type Entry } from './router/policy'
import { Recovery, RecoveryMessage } from '@/components/feedback/Recovery'
import { Loading } from '@/components/feedback/Loading'
import { BranchUnavailable, Provider } from '@/commerce/context'
import { staff } from '@/commerce/workspace'
import { readSession, signOut, staffLanding } from '@/services/auth/session'
import { InvalidWorkspace, MissingBranch } from '@/services/storage/workspace'
import { save } from '@/services/storage/download'

const ApiWorkspace = lazy(() => import('./ApiWorkspace'))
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
  if (env.mode === 'api') return <ApiWorkspace entry={entry} />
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
function fallback(error: unknown) {
  if (error instanceof MissingBranch) return <BranchUnavailable />
  if (error instanceof InvalidWorkspace)
    return <RecoveryMessage recover={() => save(error.raw, 'HMTP-raw-recovery.json')} />
  return <RecoveryMessage />
}
export function App() {
  return (
    <Recovery fallback={fallback}>
      <BrowserRouter>
        <WorkspaceRoutes />
      </BrowserRouter>
    </Recovery>
  )
}
