import { Component, useState, type ReactNode, type PropsWithChildren } from 'react'
function ExportOriginal({ recover }: { recover: () => void }) {
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button
        className="btn"
        onClick={() => {
          try {
            recover()
          } catch {
            setFailed(true)
          }
        }}
      >
        Export original browser data
      </button>
      <p role="status">{failed ? 'Saved data is unavailable in this browser.' : ''}</p>
    </>
  )
}
export function RecoveryMessage({ recover }: { recover?: () => void }) {
  return (
    <main className="empty" role="alert">
      <h1>Unable to open this preview</h1>
      {recover && <ExportOriginal recover={recover} />}
      <p>Check the connection, demo configuration and browser storage. Saved data was left in place.</p>
      <a href="/" className="btn">
        HMTP home
      </a>
    </main>
  )
}

export class Recovery extends Component<PropsWithChildren<{ fallback: (error: unknown) => ReactNode }>> {
  state: { failed: boolean; error?: unknown } = { failed: false }
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error }
  }
  render() {
    return this.state.failed ? this.props.fallback(this.state.error) : this.props.children
  }
}
