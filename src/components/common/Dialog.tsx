import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Dialog({
  title,
  content,
  close,
  closeLabel = 'Close dialog',
  children,
  wide,
}: {
  title: ReactNode
  content: ReactNode
  close: () => void
  closeLabel?: string
  children?: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const opener = document.activeElement
    d.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = prior
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      aria-labelledby={id}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault()
          close()
        }
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="between dialog-bar">
          <h2 id={id}>{title}</h2>
          <button className="icon" aria-label={closeLabel} onClick={close}>
            <X />
          </button>
        </div>
        <div className="dialog-main">{content}</div>
      </div>
      {children}
    </dialog>
  )
}
