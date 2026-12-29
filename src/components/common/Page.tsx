import type { ReactNode } from 'react'
type PageProps = { title: ReactNode; note?: ReactNode; actions?: ReactNode; children?: ReactNode }
export function Page({ title, note, actions, children }: PageProps) {
  return (
    <div className="stack rise page">
      <div className="between wrap page-head">
        <div>
          <h1>{title}</h1>
          {note && <p>{note}</p>}
        </div>
        <div className="row wrap noprint">{actions}</div>
      </div>
      {children}
    </div>
  )
}
