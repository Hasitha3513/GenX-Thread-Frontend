import { Component, useState, type PropsWithChildren } from 'react'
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
export class Recovery extends Component<PropsWithChildren<{ recover: () => void }>> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="empty" role="alert">
        <h1>Unable to open this preview</h1>
        <ExportOriginal recover={this.props.recover} />
        <p>Check the connection, demo configuration and browser storage. Saved data was left in place.</p>
        <a href="/" className="btn">
          HMTP home
        </a>
      </main>
    ) : (
      this.props.children
    )
  }
}
