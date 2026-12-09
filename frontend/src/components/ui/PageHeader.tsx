import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface PageHeaderProps {
  title: string
  subtitle?: ReactNode
  backTo?: string
  backLabel?: string
  badge?: ReactNode
}

export function PageHeader({ title, subtitle, backTo, backLabel = 'Kembali', badge }: PageHeaderProps) {
  return (
    <div className="page-header">
      {backTo && (
        <Link className="tap-link" to={backTo}>
          <ArrowLeft size={22} aria-hidden />
          <span>{backLabel}</span>
        </Link>
      )}
      <div className="row row--between">
        <h1 style={{ margin: 0 }}>{title}</h1>
        {badge}
      </div>
      {subtitle && <div className="muted">{subtitle}</div>}
    </div>
  )
}
