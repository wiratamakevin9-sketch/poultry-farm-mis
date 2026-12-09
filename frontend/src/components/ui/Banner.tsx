import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'

export type BannerTone = 'info' | 'warning' | 'error' | 'success'

const ICONS: Record<BannerTone, ReactNode> = {
  info: <Info size={22} aria-hidden />,
  warning: <AlertTriangle size={22} aria-hidden />,
  error: <AlertCircle size={22} aria-hidden />,
  success: <CheckCircle2 size={22} aria-hidden />,
}

interface BannerProps {
  tone?: BannerTone
  role?: 'alert' | 'status'
  className?: string
  children: ReactNode
}

export function Banner({ tone = 'info', role, className, children }: BannerProps) {
  const computedRole = role ?? (tone === 'error' ? 'alert' : 'status')
  const cls = ['ui-banner', `ui-banner--${tone}`, className].filter(Boolean).join(' ')
  return (
    <div className={cls} role={computedRole} aria-live={computedRole === 'alert' ? 'assertive' : 'polite'}>
      <span className="ui-banner__icon">{ICONS[tone]}</span>
      <div className="ui-banner__body">{children}</div>
    </div>
  )
}
