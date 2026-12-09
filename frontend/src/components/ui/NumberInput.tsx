import { Minus, Plus } from 'lucide-react'
import { Field } from './Field'

export interface NumberInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  error?: string
  hint?: string
  decimal?: boolean
  unit?: string
  optional?: boolean
  stepper?: boolean
  step?: number
  min?: number
}

/** Big 28px numeric input with mobile numeric keyboard and optional -/+ buttons (PRD §7.1). */
export function NumberInput({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  hint,
  decimal = false,
  unit,
  optional = false,
  stepper = false,
  step = 1,
  min = 0,
}: NumberInputProps) {
  const errorId = `${id}-error`

  function bump(delta: number) {
    const parsed = Number(value.replace(',', '.'))
    const base = Number.isFinite(parsed) && value.trim() !== '' ? parsed : 0
    const next = Math.max(min, Number((base + delta).toFixed(decimal ? 2 : 0)))
    onChange(decimal ? String(next).replace('.', ',') : String(next))
  }

  return (
    <Field id={id} label={label} unit={unit} optional={optional} hint={hint} error={error}>
      <div className="ui-number-wrap">
        {stepper && (
          <button
            type="button"
            className="ui-stepper-btn"
            aria-label={`Kurangi ${label}`}
            onClick={() => bump(-step)}
          >
            <Minus size={22} aria-hidden />
          </button>
        )}
        <input
          id={id}
          name={id}
          type="text"
          className="ui-number-input"
          inputMode={decimal ? 'decimal' : 'numeric'}
          pattern={decimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
          autoComplete="off"
          enterKeyHint="next"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : undefined}
        />
        {stepper && (
          <button
            type="button"
            className="ui-stepper-btn"
            aria-label={`Tambah ${label}`}
            onClick={() => bump(step)}
          >
            <Plus size={22} aria-hidden />
          </button>
        )}
      </div>
    </Field>
  )
}
