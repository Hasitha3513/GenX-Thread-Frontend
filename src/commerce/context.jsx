import { save } from '../services/storage/download'
import { t as localText } from './suite/locale.js'
import { device, workspaceKey as key, currentBranch } from '../services/storage/browser.js'
import { load, persist } from '../services/storage/workspace.js'
import { changeBranch, readSession, clearScope } from '../services/auth/session.js'
export { changeBranch, readSession }
export {
  buyerProfiles,
  agentProfiles,
  employeeProfiles,
  signIn,
  signOut,
  staffLanding,
} from '../services/auth/session.js'
import { atBranch, updateBranch, branches } from './suite/management.js'
import { storeData } from './suite/crm.js'
import React, { useState, useEffect, useRef, createContext, useContext } from 'react'
import {
  X,
  CheckCircle2,
  AlertCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Printer,
  Download,
  Disc3,
} from 'lucide-react'
import { transact, dateKey, label } from './domain.js'
const Context = createContext(null)
export const useApp = () => useContext(Context)
export function BranchSelector() {
  const root = load()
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
export function useLocal(key, initial) {
  const [value, set] = useState(() => JSON.parse(device.read(key) || 'null') ?? initial)
  function save(v) {
    device.write(key, JSON.stringify(v))
    set(v)
  }
  return [value, save]
}
export function Provider({ children }) {
  const [root, setDB] = useState(load),
    db = atBranch(root, currentBranch()),
    user = readSession()
  const [modal, open] = useState(null),
    [message, set] = useState(null)
  const timer = useRef()
  const [, setExpired] = useState(false)
  useEffect(() => {
    if (!user?.id?.startsWith('staff-')) return
    const recheck = () => {
      if (!readSession()) {
        clearScope()
        setExpired(true)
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
      if (e.key === key) {
        if (user?.scope && !readSession()) clearScope()
        setDB(load())
      }
    }
    const refresh = (e) => {
      if (e.persisted) location.reload()
    }
    addEventListener('pageshow', refresh)
    addEventListener('storage', update)
    return () => {
      removeEventListener('storage', update)
      removeEventListener('pageshow', refresh)
      clearTimeout(timer.current)
    }
  }, [])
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
  function run(a, success = 'Saved', callback, onApproval) {
    let result, request
    try {
      if (user?.scope && user.scope !== readSession()?.scope) throw Error('Access changed. Sign in again.')
      const current = load()
      if (root.revision !== current.revision) {
        setDB(current)
        throw Error('Data changed in another tab. Review and try again.')
      }
      const branch = a.type === 'seasonSettings' ? current : atBranch(current, currentBranch())
      const guarded =
        ['Sale', 'checkout', 'convert', 'paySale', 'payPO'].includes(a.type) || a.op === 'POS sale'
      result = transact(
        branch,
        user,
        guarded ? { ...a, requestId: crypto.randomUUID(), expectedRevision: branch.revision } : a,
      )
      request = result.db.ops.find((x) => x.kind === 'approval' && x.id === result.ref)
      result.db = updateBranch(current, branch, result.db)
      persist(result.db)
      setDB(result.db)
    } catch (error) {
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
        <Dialog key={modal.title} {...modal} close={close}>
          {toast}
        </Dialog>
      ) : (
        toast
      )}
    </Context.Provider>
  )
}
function Dialog({ title, content, close, children, wide }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = prior
    }
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="between dialog-bar">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        <div className="dialog-main">{content}</div>
      </div>
      {children}
    </dialog>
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
export function Empty({ children }) {
  return (
    <div className="empty">
      <Disc3 />
      {children || 'No matching records'}
    </div>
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
export function SearchBox({ value, onChange, placeholder = 'Search records' }) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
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
export function Grid({
  cols,
  rows,
  draw,
  filename = 'HMTP',
  csv,
  tools,
  compact = false,
  initial = '',
  pageSize = 12,
}) {
  const [q, set] = useState(initial),
    [page, to] = useState(0)
  const shown = rows.filter((row) => !q || JSON.stringify(row).toLowerCase().includes(q.toLowerCase().trim()))
  const last = Math.max(0, Math.ceil(shown.length / pageSize) - 1),
    current = Math.min(last, page)
  const visible = compact ? shown : shown.slice(current * pageSize, (current + 1) * pageSize)
  return (
    <div className={compact ? 'grid-box' : 'grid-box records'}>
      {!compact && (
        <div className="grid-tools noprint">
          <SearchBox
            value={q}
            onChange={(x) => {
              set(x)
              to(0)
            }}
          />
          {tools}
          {csv && (
            <button
              className="btn"
              disabled={!shown.length}
              onClick={() => exportCSV(filename, [cols, ...shown.map(csv)])}
            >
              <Download /> CSV
            </button>
          )}
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, index) => (
              <tr key={row.id || index}>
                {draw(row).map((cell, i) => (
                  <td key={i} data-field={cols[i]}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!visible.length && <Empty />}
      {!compact && (
        <div className="between pagination noprint">
          <span>{shown.length} records</span>
          <div className="row">
            <button
              className="icon"
              aria-label="Previous page"
              disabled={!current}
              onClick={() => to(current - 1)}
            >
              <ChevronLeft />
            </button>
            {current + 1} / {last + 1}
            <button
              className="icon"
              aria-label="Next page"
              disabled={current >= last}
              onClick={() => to(current + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
