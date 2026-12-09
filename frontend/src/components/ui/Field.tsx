import type { ReactNode } from 'react'

interface FieldProps {
  id?: string
  label: string
  unit?: string
  optional?: boolean
  hint?: string
  error?: string
  children: ReactNode
}

export function Field({ id, label, unit, optional, hint, error, children }: FieldProps) {
  const errorId = id ? `${id}-error` : undefined
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>
        {label}
        {unit && <span className="muted"> ({unit})</span>}
        {optional && <span className="muted"> – opsional</span>}
      </label>
      {children}
      {hint && <span className="ui-field__hint">{hint}</span>}
      {error && (
        <span id={errorId} className="field-error" role="alert" aria-live="polite">
          {error}
        </span>
      )}
    </div>
  )
}
