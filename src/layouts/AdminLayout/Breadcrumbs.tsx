import { ChevronRight } from 'lucide-react'
import './breadcrumbs.css'
type Crumb = { label: string; href?: string }
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null
  return (
    <nav className="erp-path noprint" aria-label="Breadcrumb">
      <ol>
        {items.map(({ label, href }, i) => (
          <li key={i} aria-current={i === items.length - 1 ? 'page' : undefined}>
            {i > 0 && <ChevronRight aria-hidden="true" size={14} />}
            {href ? (
              <a href={href} aria-label={'Back to ' + label}>
                {label}
              </a>
            ) : (
              label
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
