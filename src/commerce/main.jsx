import React, { lazy, Suspense, useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Eye, EyeOff, ShoppingCart, UserRound, Warehouse } from 'lucide-react'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import {
  BranchSelector,
  Logo,
  buyerProfiles,
  employeeProfiles,
  agentProfiles,
  Provider,
  signIn,
  staffLanding,
  signOut,
  readSession,
} from './context'
import { profile, staff, matchesDemo } from './domain'
import './base.css'
const Store = lazy(() => import('./Store'))
const ERP = lazy(() => import('./erp/ERP'))
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
function Google({ error }) {
  const [ready, set] = useState(false),
    [preview, toggle] = useState(false)
  useEffect(() => {
    if (!clientId) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => set(true)
    script.onerror = () => error('Google sign-in could not load. Try the demo credentials.')
    document.head.append(script)
    return () => script.remove()
  }, [])
  function start() {
    if (!clientId) {
      toggle(!preview)
      return
    }
    const fail = () => error('Google sign-in was not completed. Please try again.')
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: 'openid',
        error_callback: fail,
        callback: async (result) => {
          if (!result.access_token) return fail()
          try {
            const r = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
              headers: { Authorization: 'Bearer ' + result.access_token },
            })
            const data = await r.json()
            if (!r.ok || !data.sub) return fail()
            signIn('google-' + data.sub)
          } catch {
            fail()
          }
        },
      })
      .requestAccessToken({ prompt: 'select_account' })
  }
  return (
    <>
      <button type="button" className="btn block" disabled={!!clientId && !ready} onClick={start}>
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
        Continue with Google{!clientId && ' · Demo'}
      </button>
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
function Login() {
  const agents = agentProfiles()
  const buyers = buyerProfiles()
  const [buyer, pickBuyer] = useState(buyers[0]?.id)
  const [name, set] = useState(''),
    [pwd, pass] = useState(''),
    [error, warn] = useState(''),
    [visible, eye] = useState(false)
  function submit(e) {
    e.preventDefault()
    const id = name.trim().toLowerCase()
    if (
      matchesDemo(id, pwd) ||
      ((Object.hasOwn(agents, id) || employeeProfiles().some((x) => x.login === id)) && pwd === 'Demo123')
    )
      signIn(id)
    else
      warn(
        id.startsWith('staff-')
          ? 'Check your staff username, password, branch and allowed hours. Ask the manager to review access in Settings.'
          : 'Use one of the demo usernames and its matching password.',
      )
  }
  return (
    <div className="login">
      <section className="login-cover">
        <Logo />
        <div>
          <div className="over">Heavy Machinery Tyre Point</div>
          <h2>
            Ready to
            <br />
            <em>roll.</em>
          </h2>
        </div>
      </section>
      <main>
        <a className="link" href="/store/">
          <ShoppingCart /> Back to store
        </a>
        <h1>Sign in</h1>
        <BranchSelector />
        <p>Customers can track orders. Staff go directly to their ERP workspace.</p>
        <form className="stack" onSubmit={submit} autoComplete="off">
          <label className="field">
            Username
            <input
              name="username"
              placeholder="Demo username"
              value={name}
              onChange={(e) => set(e.target.value)}
              required
              autoComplete="off"
            />
          </label>
          <label className="field">
            Password
            <div className="password">
              <input
                type={visible ? 'text' : 'password'}
                required
                value={pwd}
                placeholder="Demo password"
                autoComplete="off"
                onChange={(e) => pass(e.target.value)}
              />
              <button
                className="icon"
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => eye(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="btn gold">Sign in</button>
          <Google error={warn} />
          {buyers.length > 0 && (
            <details>
              <summary>Other demo customers & corporate buyers</summary>
              <div className="stack">
                <select aria-label="Demo buyer" value={buyer} onChange={(e) => pickBuyer(e.target.value)}>
                  {buyers.map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={() => signIn(buyer)}>
                  Open customer account
                </button>
              </div>
            </details>
          )}
          <div className="hint">
            <strong>Try a demo account</strong>
            <p>Open a sample workspace below. Use demo details only.</p>
            <div className="row wrap">
              {Object.entries({ ...profile, ...agents }).map(([id, d]) => (
                <button key={id} type="button" className="btn sm" onClick={() => signIn(id)}>
                  {id === 'customer' ? <UserRound /> : <Warehouse />}
                  {d.role === 'Agent' ? 'Agent · ' + d.name : d.role}
                </button>
              ))}
            </div>
          </div>
        </form>
      </main>
    </div>
  )
}
function Root() {
  const route = location.pathname.split('/')[1]
  const u = readSession()
  if (route === 'login' && u) {
    location.replace(staff(u) ? staffLanding(u) : '/account/')
    return null
  }
  if (route === 'login') return <Login />
  if ((route === 'account' || route === 'erp') && !u) {
    location.replace(
      route === 'erp' && location.hash === '#settings/access'
        ? '/login/?next=access'
        : route === 'erp' && location.hash === '#settings/seasons'
          ? '/login/?next=seasons'
          : '/login/',
    )
    return null
  }
  if (route === 'erp' && !staff(u))
    return (
      <div className="empty">
        <h1>Staff sign-in required</h1>
        <a href="/account/" className="btn">
          My account
        </a>
        <button className="btn gold" onClick={signOut}>
          Switch accounts
        </button>
      </div>
    )
  return (
    <Provider>
      <Suspense fallback={<div className="empty">Loading HMTP…</div>}>
        {route === 'erp' ? <ERP /> : <Store account={route === 'account'} />}
      </Suspense>
    </Provider>
  )
}
class Recovery extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="empty">
        <h1>Unable to open this preview</h1>
        <Rescue />
        <p>Enable browser storage and try again. Your saved data was left in place.</p>
        <a href="/" className="btn">
          HMTP home
        </a>
      </div>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')).render(
  <Recovery>
    <Root />
  </Recovery>,
)

import { Rescue } from './review/Office'
