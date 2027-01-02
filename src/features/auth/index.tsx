import { companyCode, resolveCompanyLogin } from '../../domain/rules/companyLogin'
import { useState } from 'react'
import { Eye, EyeOff, ShoppingCart, UserRound, Warehouse } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { credentials, type Credentials } from './schemas/login'
import { Google } from './Google'
import { BranchSelector, Logo } from '../../commerce/context'
import { profile } from '../../commerce/workspace'
import { agentProfiles, buyerProfiles, signIn, credentialsMatch } from '../../services/auth/session'

export default function Login({
  authenticate,
}: { authenticate?: (user: Credentials) => Promise<void> } = {}) {
  const agents = authenticate ? {} : agentProfiles()
  const buyers = authenticate ? [] : buyerProfiles()
  const [buyer, pickBuyer] = useState(buyers[0]?.id),
    [error, warn] = useState(''),
    [visible, eye] = useState(false)
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({ resolver: zodResolver(credentials) })
  const typed = watch('username') || ''
  const resolved = !authenticate && resolveCompanyLogin(typed)
  function submit({ username, password }: Credentials) {
    if (authenticate)
      return authenticate({ username, password }).catch(() =>
        warn('Sign-in failed. Check your credentials and connection.'),
      )
    const id = resolveCompanyLogin(username)
    if (!id) {
      warn('Use Username.HMTP for staff or customer for the store. Check the company code.')
      return
    }
    if (credentialsMatch(id, password)) signIn(id)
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
        {!authenticate && <BranchSelector />}
        {authenticate ? (
          <p>Staff use username.company. Customers use their store login.</p>
        ) : (
          <p>
            Staff sign in with Username.{companyCode}, for example admin.{companyCode}. Store customers use
            customer.
          </p>
        )}
        <form
          className="stack"
          noValidate
          onSubmit={handleSubmit(submit, () => warn(''))}
          onInput={() => warn('')}
          autoComplete="off"
        >
          <div className="field">
            <label htmlFor="login-username">Username</label>
            <input
              id="login-username"
              {...register('username')}
              aria-invalid={!!errors.username}
              aria-describedby={errors.username ? 'username-error' : undefined}
              placeholder={authenticate ? 'username' : 'Demo username'}
              required
              autoComplete="off"
            />
            {errors.username && (
              <span role="alert" className="error" id="username-error">
                {errors.username.message}
              </span>
            )}
          </div>
          <div aria-live="polite">
            {resolved && resolved !== 'customer' && (
              <strong>Heavy Machinery Tyre Point · {companyCode}</strong>
            )}
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <div className="password">
              <input
                id="login-password"
                type={visible ? 'text' : 'password'}
                required
                {...register('password')}
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                placeholder={authenticate ? 'password' : 'Demo password'}
                autoComplete="off"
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
            {errors.password && (
              <span role="alert" className="error" id="password-error">
                {errors.password.message}
              </span>
            )}
          </div>
          <div role="alert" id="login-error" className="error">
            {error}
          </div>
          <button disabled={isSubmitting} className="btn gold">
            Sign in
          </button>
          {!authenticate && <Google error={warn} />}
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
                <button
                  type="button"
                  className="btn"
                  disabled={!buyer}
                  onClick={() => buyer && signIn(buyer)}
                >
                  Open customer account
                </button>
              </div>
            </details>
          )}
          {!authenticate && (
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
          )}
        </form>
      </main>
    </div>
  )
}
