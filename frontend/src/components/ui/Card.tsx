import type { HTMLAttributes, ReactNode } from 'react'

interface CardProps extends HTMLAttributes<HTMLElement> {
  tone?: 'default' | 'warning' | 'danger'
  stack?: boolean
  children: ReactNode
}

export function Card({ tone = 'default', stack = false, className, children, ...rest }: CardProps) {
  const cls = [
    'ui-card',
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
