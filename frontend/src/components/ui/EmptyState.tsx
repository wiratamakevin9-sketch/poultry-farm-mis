import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="ui-card empty-state">
      <div className="empty-state__icon">{icon ?? <Inbox size={28} aria-hidden />}</div>
      <h2 style={{ margin: 0 }}>{title}</h2>
      {description && (
        <p className="muted" style={{ margin: 0 }}>
          {description}
        </p>
      )}
      {action}
    </div>
  )
}
