import { AlertTriangle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'

export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info'

const ICONS: Record<BadgeTone, ReactNode> = {
  neutral: <Clock size={16} aria-hidden />,
  ok: <CheckCircle2 size={16} aria-hidden />,
  warn: <AlertTriangle size={16} aria-hidden />,
  bad: <XCircle size={16} aria-hidden />,
  info: <Info size={16} aria-hidden />,
}

interface BadgeProps {
  tone?: BadgeTone
  icon?: ReactNode
  children: ReactNode
}

/** Status badge that always pairs an icon with text (PRD §7.1: never colour alone). */
export function Badge({ tone = 'neutral', icon, children }: BadgeProps) {
  const cls = ['ui-badge', tone !== 'neutral' && `ui-badge--${tone}`].filter(Boolean).join(' ')
  return (
    <span className={cls}>
      {icon ?? ICONS[tone]}
      <span>{children}</span>
    </span>
  )
}

export const StatusChip = Badge
