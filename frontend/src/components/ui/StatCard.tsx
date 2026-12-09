import type { ReactNode } from 'react'

interface StatCardProps {
  eyebrow?: string
  label: string
  value: ReactNode
  meta?: ReactNode
  icon?: ReactNode
  className?: string
}

/** Blurred glass KPI stat card with tabular numerals and generous breathing room. */
export function StatCard({ eyebrow, label, value, meta, icon, className }: StatCardProps) {
  return (
    <div className={['stat-card glass-surface', className].filter(Boolean).join(' ')}>
      <div className="row-between">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : <span className="stat-card__label">{label}</span>}
        {icon && <span className="action-tile__icon" style={{ width: 38, height: 38 }}>{icon}</span>}
      </div>
      {eyebrow && <span className="stat-card__label">{label}</span>}
      <div className="stat-card__value">{value}</div>
      {meta && <div>{meta}</div>}
    </div>
  )
}
