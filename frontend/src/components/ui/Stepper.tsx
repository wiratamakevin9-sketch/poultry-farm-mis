import { Check } from 'lucide-react'

interface StepperProps {
  steps: string[]
  current: number // 0-based index
  onSelect?: (index: number) => void
}

export function Stepper({ steps, current, onSelect }: StepperProps) {
  return (
    <nav className="stepper" aria-label="Tahapan pengisian">
      <div className="stepper__label">
        Langkah {current + 1} dari {steps.length}: {steps[current]}
      </div>
      <div className="stepper__track">
        {steps.map((title, idx) => {
          const done = idx < current
          const active = idx === current
          const cls = [
            'stepper__pill',
            active && 'stepper__pill--active',
            done && 'stepper__pill--done',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={title}
              type="button"
              className={cls}
              aria-current={active ? 'step' : undefined}
              onClick={() => onSelect?.(idx)}
            >
              {done ? (
                <>
                  <Check size={16} aria-hidden />
                  <span>{title}</span>
                </>
              ) : (
                <span>{`${idx + 1}. ${title}`}</span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
