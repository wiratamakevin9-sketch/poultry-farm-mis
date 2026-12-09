import { Search } from 'lucide-react'
import type { ReactNode } from 'react'

export interface FilterChipOption {
  value: string
  label: string
  count?: number
}

interface FilterBarProps {
  search?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  searchLabel?: string
  chips?: FilterChipOption[]
  activeChip?: string
  onChipChange?: (value: string) => void
  extra?: ReactNode
}

/** Reference A style filter bar: search pill + wrapping filter chips + optional right controls. */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Cari…',
  searchLabel = 'Cari',
  chips,
  activeChip,
  onChipChange,
  extra,
}: FilterBarProps) {
  return (
    <div className="filter-bar">
      {(onSearchChange || extra) && (
        <div className="filter-bar__row">
          {onSearchChange && (
            <div className="filter-bar__search">
              <Search size={18} aria-hidden />
              <input
                type="search"
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                value={search ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
          )}
          {extra && <div className="row">{extra}</div>}
        </div>
      )}
      {chips && chips.length > 0 && onChipChange && (
        <div className="chip-row" role="group" aria-label="Saring">
          {chips.map((c) => {
            const active = activeChip === c.value
            return (
              <button
                key={c.value}
                type="button"
                className={`filter-chip ${active ? 'filter-chip--active' : ''}`}
                aria-pressed={active}
                onClick={() => onChipChange(c.value)}
              >
                <span>{c.label}</span>
                {c.count !== undefined && <span className="tabular">({c.count})</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
