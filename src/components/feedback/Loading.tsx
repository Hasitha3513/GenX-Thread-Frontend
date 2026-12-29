export function Loading() {
  return (
    <div className="empty" role="status" aria-live="polite">
      <span className="loading-line" aria-hidden="true" />
      Loading HMTP…
    </div>
  )
}
