import type { SelectHTMLAttributes } from 'react'
import { Field } from './Field'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string
  label: string
  optional?: boolean
  hint?: string
  error?: string
}

export function Select({ id, label, optional, hint, error, children, ...rest }: SelectProps) {
  return (
    <Field id={id} label={label} optional={optional} hint={hint} error={error}>
      <select
        id={id}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? `${id}-error` : undefined}
        {...rest}
      >
        {children}
      </select>
    </Field>
  )
}
