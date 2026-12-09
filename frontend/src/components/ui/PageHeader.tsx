import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  subtitle?: ReactNode
  backTo?: string
  backLabel?: string
  badge?: ReactNode
  actions?: ReactNode
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  backTo,
  backLabel = 'Kembali',
  badge,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      {backTo && (
        <div>
          <Link className="tap-link" to={backTo}>
            <ArrowLeft size={20} aria-hidden />
            <span>{backLabel}</span>
          </Link>
        </div>
      )}
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <div className="page-header__top">
        <div className="stack-sm" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 12 }}>
            <h1>{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
    </header>
  )
}
