import type { HTMLAttributes, ReactNode } from 'react'

interface CardProps extends HTMLAttributes<HTMLElement> {
  tone?: 'default' | 'warning' | 'danger'
  glass?: boolean
  stack?: boolean
  children: ReactNode
}

/** Solid translucent card (no blur) for lists, tables, and repeated items. Pass `glass` for hero/panel cards. */
export function Card({
  tone = 'default',
  glass = false,
  stack = false,
  className,
  children,
  ...rest
}: CardProps) {
  const cls = [
    'ui-card',
    glass && 'ui-card--glass',
    tone === 'warning' && 'card--warning',
    tone === 'danger' && 'card--danger',
    stack && 'stack',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <section className={cls} {...rest}>
      {children}
    </section>
  )
}

/** Blurred translucent glass surface for hero cards, KPI cards, and sticky panels (Redesign V2). */
export function GlassCard({
  tone = 'default',
  stack = false,
  className,
  children,
  ...rest
}: Omit<CardProps, 'glass'>) {
  return (
    <Card glass tone={tone} stack={stack} className={className} {...rest}>
      {children}
    </Card>
  )
}
