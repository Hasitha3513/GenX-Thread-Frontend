import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

export function useMobileNavigation() {
  const [mobile, set] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const rail = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!mobile) return
    const button = trigger.current
    const narrow = window.matchMedia('(max-width: 1080px)')
    const reset = () => set(false)
    narrow.addEventListener('change', reset)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    rail.current?.querySelector<HTMLButtonElement>('.mobile')?.focus()
    return () => {
      narrow.removeEventListener('change', reset)
      document.body.style.overflow = previous
      if (narrow.matches) button?.focus()
    }
  }, [mobile])

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!mobile) return
    if (event.key === 'Escape') {
      event.preventDefault()
      set(false)
    }
    if (event.key !== 'Tab') return
    const links = event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')
    const first = links[0]
    const last = links[links.length - 1]
    if (event.target === (event.shiftKey ? first : last)) {
      event.preventDefault()
      const next = event.shiftKey ? last : first
      next?.focus()
    }
  }

  return { mobile, set, trigger, rail, onKeyDown }
}
