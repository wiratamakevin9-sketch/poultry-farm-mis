import type { ReactNode } from 'react'

interface StatCardProps {
  eyebrow?: string
  label: string
  value: ReactNode
  meta?: ReactNode
  hint?: ReactNode
  tone?: 'ok' | 'warn' | 'bad' | 'info' | 'neutral'
  icon?: ReactNode
  className?: string
}

/** Blurred glass KPI stat card with tabular numerals and generous breathing room. */
export function StatCard({
  eyebrow,
  label,
  value,
  meta,
  hint,
  tone,
  icon,
  className,
}: StatCardProps) {
  const toneClass =
    tone === 'bad'
      ? 'ui-card--danger'
      : tone === 'warn'
        ? 'ui-card--warning'
        : ''
  const footer = meta ?? (hint ? <span className="muted">{hint}</span> : null)
  return (
    <div className={['stat-card kpi glass-surface', toneClass, className].filter(Boolean).join(' ')}>
      <div className="row--between">
        {eyebrow ? (
          <span className="eyebrow">{eyebrow}</span>
        ) : (
          <span className="stat-card__label">{label}</span>
        )}
        {icon && (
          <span className="action-tile__icon" style={{ width: 38, height: 38 }}>
            {icon}
          </span>
        )}
      </div>
      {eyebrow && <span className="stat-card__label">{label}</span>}
      <div className="stat-card__value">{value}</div>
      {footer && <div>{footer}</div>}
    </div>
  )
}
