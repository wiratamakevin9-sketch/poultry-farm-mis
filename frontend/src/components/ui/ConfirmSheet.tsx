import { useEffect } from 'react'
import { Button } from './Button'

interface ConfirmSheetProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Bottom sheet on phones, modal on desktop. Replaces window.confirm (PRD §7.1 & §7.5). */
export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel = 'Ya, lanjutkan',
  cancelLabel = 'Batal',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="sheet">
        <h2 id="confirm-sheet-title" style={{ margin: 0 }}>
          {title}
        </h2>
        <p style={{ margin: 0 }}>{message}</p>
        <div className="stack stack--tight">
          <Button
            variant={danger ? 'danger-solid' : 'primary'}
            size="lg"
            fullWidth
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
          <Button variant="secondary" size="lg" fullWidth onClick={onCancel}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
