import { DataGrid } from '../components/tables/DataGrid'
import { Dialog } from '../components/common/Dialog'
export { SearchBox } from '../components/forms/SearchBox'
export { Empty } from '../components/feedback/Empty'
import { save } from '../services/storage/download'
import { t as localText } from './suite/locale.js'
import { workspaceKey as key, currentBranch } from '../services/storage/browser.js'
import { load, readExisting, persist, withWorkspaceLock, WorkspaceUnavailable, MissingBranch } from '../services/storage/workspace'
import { changeBranch, readSession, clearScope } from '../services/auth/session'
export { changeBranch, readSession }
export {
  buyerProfiles,
  agentProfiles,
  employeeProfiles,
  signIn,
  signOut,
  staffLanding,
} from '../services/auth/session'
import { atBranch, updateBranch, branches } from './suite/management.js'
import { storeData } from './suite/crm.js'
import React, { useState, useEffect, useRef, createContext, useContext } from 'react'
import { X, CheckCircle2, AlertCircle, Printer } from 'lucide-react'
import { transact, dateKey, label } from './domain.js'
const Context = createContext(null)
export const useApp = () => useContext(Context)
export function BranchUnavailable() {
  return (
    <main className="empty" role="alert">
      <h1>Branch unavailable</h1>
      <p>Select head office to continue, then choose an available branch.</p>
      <button className="btn gold" onClick={() => changeBranch('HQ')}>Select head office</button>
    </main>
  )
}
export function BranchSelector() {
  const root = useApp()?.root ?? load()
  if (!root.branches?.length) return null
  return (
    <label className="field">
      Branch
      <select value={currentBranch()} onChange={(e) => changeBranch(e.target.value)}>
        {branches(root).map((x) => (
          <option value={x.branchId || 'HQ'} key={x.branchId || 'HQ'}>
            {x.branchName || 'Colombo'}
          </option>
        ))}
      </select>
    </label>
  )
}
export function useHash(defaultTab) {
  const get = () => location.hash.slice(1) || defaultTab
  const [hash, set] = useState(get)
  useEffect(() => {
    const change = () => {
      set(get())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return hash
}
export function Provider({ children }) {
  const [root, setDB] = useState(load),
    branchId = currentBranch(),
    db = root && atBranch(root, branchId),
    user = db && readSession()
  const [modal, open] = useState(null),
    [message, set] = useState(null)
  const timer = useRef()
  const stopped = useRef(false)
  const [missing, setMissing] = useState(false)
  function stop(error) {
    setMissing(error instanceof MissingBranch)
    stopped.current = true
    setDB(null)
  }
  const [, setExpired] = useState(false)
  useEffect(() => {
    if (!user?.id?.startsWith('staff-')) return
    const recheck = () => {
      try {
        readExisting()
        if (!readSession()) {
          clearScope()
          setExpired(true)
        }
      } catch (error) {
        stop(error)
      }
    }
    const tick = setInterval(recheck, 15000)
    window.addEventListener('focus', recheck)
    return () => {
      clearInterval(tick)
      window.removeEventListener('focus', recheck)
    }
  }, [user?.scope])
  function notify(text, error = false) {
    clearTimeout(timer.current)
    set({ text, error })
    timer.current = setTimeout(() => set(null), error ? 6000 : 3400)
  }
  function close() {
    open(null)
    set(null)
  }
  function show(title, content, wide = false) {
    set(null)
    open({ title, content, wide })
  }
  useEffect(() => {
    function update(e) {
      if (stopped.current || (e.key !== key && e.key !== null)) return
      if (e.key === null || e.newValue === null) return stop()
      try {
        const next = readExisting()
        if (user?.scope && !readSession()) clearScope()
        setDB(next)
      } catch (error) {
        stop(error)
      }
    }
    const refresh = (e) => {
      if (e.persisted) location.reload()
    }
    stopped.current = false
    addEventListener('pageshow', refresh)
    addEventListener('storage', update)
    return () => {
      stopped.current = true
      removeEventListener('storage', update)
      removeEventListener('pageshow', refresh)
      clearTimeout(timer.current)
    }
  }, [])
  if (missing || (root && !db)) return <BranchUnavailable />
  if (!root)
    return (
      <main className="empty" role="alert">
        <h1>Workspace unavailable</h1>
        <p>Saved data was removed or could not be read. Check your browser data before reopening the workspace.</p>
        <a className="btn" href="/">HMTP home</a>
      </main>
    )
  // Session access may change while this tab is open. Unmount protected views
  // and any open modal as soon as another tab revokes the session.
  if (!user && ['/erp', '/account'].includes('/' + location.pathname.split('/')[1]))
    return (
      <main className="empty">
        <h1>Workspace access changed</h1>
        <a className="btn gold" href="/login/">
          Sign in again
        </a>
      </main>
    )
  async function run(a, success = 'Saved', callback, onApproval, canCommit, consumeCart) {
    let result, request
    try {
      await withWorkspaceLock(() => {
        if (stopped.current) throw new WorkspaceUnavailable()
        const current = readExisting()
        const session = readSession()
        if (branchId !== currentBranch() || user?.id !== session?.id || user?.scope !== session?.scope)
          throw Error('Access changed. Sign in again.')
        if (root.revision !== current.revision) {
          setDB(current)
          throw Error('Data changed in another tab. Review and try again.')
        }
        if (canCommit && !canCommit())
          throw Error(
            consumeCart
              ? 'Cart unavailable. Review the saved cart before checkout.'
              : 'Delivery outbox changed. Reload before editing.',
          )
        const branch = a.type === 'seasonSettings' ? current : atBranch(current, branchId)
        const guarded =
          ['Sale', 'checkout', 'convert', 'paySale', 'payPO'].includes(a.type) || a.op === 'POS sale'
        result = transact(
          branch,
          user,
          guarded
            ? { ...a, requestId: a.requestId ?? crypto.randomUUID(), expectedRevision: branch.revision }
            : a,
        )
        request = result.db.ops.find((x) => x.kind === 'approval' && x.id === result.ref)
        result.db = updateBranch(current, branch, result.db)
        if (consumeCart) {
          const saved = consumeCart({ ref: result.ref }, () => {
            persist(result.db)
            return true
          })
          if (!saved) throw Error('Cart unavailable. Review the saved cart before checkout.')
        } else persist(result.db)
        setDB(result.db)
      })
    } catch (error) {
      if (error instanceof WorkspaceUnavailable) {
        stop(error)
        return false
      }
      notify(user?.role === 'Customer' ? localText(error.message) : error.message, true)
      return false
    }
    close()
    if (request?.status === 'Pending') {
      const reviewer = request.role === 'Manager' ? 'Accounts' : 'manager'
      notify('Sent to ' + reviewer + ' for review · ' + result.ref + ' · No transaction posted')
      onApproval?.(result.ref)
      return true
    }
    if (request) {
      notify([request.id, request.status, request.ref].filter(Boolean).join(' · '))
      return true
    }
    if (callback) callback(result.ref)
    if (success) notify(success)
    return true
  }
  const toast = message && (
    <div className={'toast ' + (message.error ? 'danger' : '')} role={message.error ? 'alert' : 'status'}>
      {message.error ? <AlertCircle /> : <CheckCircle2 />}
      {message.text}
      <button aria-label="Dismiss" onClick={() => set(null)}>
        <X />
      </button>
    </div>
  )
  return (
    <Context.Provider
      value={{
        root,
        changeBranch,
        db: location.pathname.split('/')[1] === 'store' ? storeData(db, user?.id, dateKey()) : db,
        user,
        run,
        show,
        close,
        notify,
      }}
    >
      {children}
      {modal ? (
        <Dialog
          key={modal.title}
          {...modal}
          close={close}
          closeLabel={location.pathname.startsWith('/erp') ? undefined : localText('Close dialog')}
        >
          {toast}
        </Dialog>
      ) : (
        toast
      )}
    </Context.Provider>
  )
}
export function Logo() {
  return (
    <a className="mark" href="/" aria-label="Heavy Machinery Tyre Point home">
      <img src="/hmtp.webp" alt="HMTP" width="137" height="51" />
    </a>
  )
}
export function Badge({ children }) {
  const good = [
    'Cleared',
    'Delivered',
    'Accepted',
    'Ordered',
    'Approved',
    'Active',
    'Paid',
    'Received',
    'Completed',
    'Converted',
    'In stock',
    'Income',
    'Ready',
  ]
  const bad = [
    'Bounced',
    'Failed',
    'Declined',
    'Withdrawn',
    'Rejected',
    'Cancelled',
    'Out of stock',
    'Expired',
    'Inactive',
    'Expense',
    'Unpaid',
  ]
  const cls = good.includes(children)
    ? 'green'
    : bad.includes(children)
      ? 'red'
      : ['Pending', 'Partial', 'Low stock', 'Placed', 'Open', 'Ordered'].includes(children)
        ? 'amber'
        : 'blue'
  return <span className={'badge ' + cls}>{children}</span>
}
export function Field({ title, options, children, ...props }) {
  return (
    <label className="field">
      <span>{title}</span>
      {children ||
        (options ? (
          <select {...props}>
            {options.map((o) => {
              const [val, msg] = Array.isArray(o) ? o : [o, o]
              return (
                <option key={val} value={val}>
                  {msg}
                </option>
              )
            })}
          </select>
        ) : (
          <input {...props} />
        ))}
    </label>
  )
}
export function Form({ children, submit, button = 'Save changes', disabled = false }) {
  const { close } = useApp()
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        submit(Object.fromEntries(new FormData(e.currentTarget)))
      }}
    >
      {children}
      <div className="row end form-end">
        <button type="button" className="btn" onClick={close}>
          {localText('Cancel')}
        </button>
        <button className="btn gold" disabled={disabled}>
          {button}
        </button>
      </div>
    </form>
  )
}
export function Photo({ p }) {
  return (
    <div className="row sku">
      <img src={p.picture} alt="" loading="lazy" />
      <div>
        <strong>
          {p.brand} {p.name}
        </strong>
        <small>{label(p).split('· ').at(-1)}</small>
      </div>
    </div>
  )
}
export function exportCSV(name, rows) {
  const quote = (cell) => {
    let txt = String(cell ?? '')
    if (typeof cell === 'string' && /^[\s]*[=+@-]/.test(txt)) txt = "'" + txt
    return '"' + txt.replaceAll('"', '""') + '"'
  }
  save(
    '\ufeff' + rows.map((r) => r.map(quote).join(',')).join('\r\n'),
    name + '.csv',
    'text/csv;charset=utf-8;',
  )
}
export function Print() {
  return (
    <button type="button" className="btn noprint" onClick={() => print()}>
      <Printer /> {localText('Print / PDF')}
    </button>
  )
}
export function Grid(props) {
  return <DataGrid {...props} download={exportCSV} />
}
