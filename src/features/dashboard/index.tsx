import { useEffect, useState } from 'react'
import { PanelsTopLeft } from 'lucide-react'
import { dashboardKey, readDashboard, writeDashboard, type Panel } from '../../services/storage/dashboard'
import './dashboard.css'

const labels: Record<Panel, string> = {
  summary: 'Summary cards',
  earnings: 'Earnings',
  insights: 'Business insights',
  cash: 'Cash flow',
  attention: 'Alerts or balances',
  recent: 'Recent activity',
}
const base: Panel[] = ['summary', 'attention', 'recent']
const expanded: Panel[] = ['summary', 'earnings', 'insights', 'cash', 'attention', 'recent']

export function useDashboard(user: string, finance: boolean) {
  const key = dashboardKey(user)
  const panels = finance ? expanded : base
  const [settings, setSettings] = useState(() => readDashboard(key))
  const [message, setMessage] = useState('')
  const visible = (panel: Panel) => panels.includes(panel) && !settings.hidden.includes(panel)
  function save(hidden: Panel[]) {
    try {
      writeDashboard(key, hidden)
      setSettings({ hidden, error: false })
      setMessage('Layout saved on this device.')
    } catch {
      setMessage('Layout could not be saved. Check browser storage.')
    }
  }
  function toggle(panel: Panel) {
    if (!panels.includes(panel)) return
    save(visible(panel) ? [...settings.hidden, panel] : settings.hidden.filter((p) => p !== panel))
  }
  return {
    visible,
    panels,
    toggle,
    reset: () => save([]),
    message: message || (settings.error ? 'Saved layout unavailable. Showing defaults.' : ''),
  }
}

export function DashboardOptions({ controls }: { controls: ReturnType<typeof useDashboard> }) {
  const { panels, visible, toggle, reset, message } = controls
  const count = panels.filter(visible).length
  return (
    <details className="gx-layout noprint">
      <summary>
        <PanelsTopLeft size={17} /> Customize dashboard{' '}
        <span>
          {count} of {panels.length} visible
        </span>
      </summary>
      <fieldset>
        <legend>My panels on this branch</legend>
        {panels.map((panel) => (
          <label key={panel}>
            <input type="checkbox" checked={visible(panel)} onChange={() => toggle(panel)} />
            {labels[panel]}
          </label>
        ))}
      </fieldset>
      <div className="between wrap">
        <button className="btn sm" type="button" onClick={reset}>
          Reset layout
        </button>
        <small role="status">{message}</small>
      </div>
    </details>
  )
}

type Keys = Pick<
  KeyboardEvent,
  'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'isComposing' | 'repeat' | 'defaultPrevented'
>
export function shortcut(e: Keys, canSell: boolean, editing: boolean) {
  if (editing || e.defaultPrevented || e.repeat || e.isComposing || e.shiftKey) return null
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) return !e.altKey && key === 'k' ? 'search' : null
  if (!e.altKey) return null
  if (key === 'n') return 'notifications'
  if (key === 'p' && canSell) return 'pos'
  return null
}

export function useWorkspaceKeys(canSell: boolean, openSearch: () => void) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const target = event.target
      const editing =
        !!document.querySelector('dialog[open]') ||
        (target instanceof HTMLElement &&
          (target.isContentEditable || !!target.closest('input, select, textarea, [role="textbox"]')))
      const page = shortcut(event, canSell, editing)
      if (!page) return
      event.preventDefault()
      if (page === 'search') openSearch()
      else window.location.hash = page
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [canSell, openSearch])
}
