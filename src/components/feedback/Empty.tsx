import type { PropsWithChildren } from 'react'
import { Disc3 } from 'lucide-react'
export function Empty({ children }: PropsWithChildren) {
  return (
    <div className="empty" role="status">
      <Disc3 aria-hidden="true" />
      {children || 'No matching records'}
    </div>
  )
}
