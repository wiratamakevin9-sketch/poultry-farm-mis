import type { ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  align?: 'left' | 'right'
  render: (row: T) => ReactNode
}

interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  renderMobileCard: (row: T) => ReactNode
  selectedKey?: string | null
  onSelectRow?: (row: T) => void
  caption?: string
}

/** Real sticky-header table on tablet/desktop (>= 768px), solid translucent cards on phones (< 768px). */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  renderMobileCard,
  selectedKey,
  onSelectRow,
  caption,
}: DataTableProps<T>) {
  return (
    <>
      <div className="only-mobile stack-sm">
        {rows.map((row) => (
          <div key={rowKey(row)}>{renderMobileCard(row)}</div>
        ))}
      </div>
      <div
        className="only-desktop table-scroll"
        tabIndex={0}
        role="region"
        aria-label={caption || 'Tabel data'}
      >
        <table className="data-table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={c.align === 'right' ? 'num' : undefined}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const key = rowKey(row)
              const selected = selectedKey === key
              return (
                <tr
                  key={key}
                  className={selected ? 'is-selected' : undefined}
                  onClick={onSelectRow ? () => onSelectRow(row) : undefined}
                  style={onSelectRow ? { cursor: 'pointer' } : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={c.align === 'right' ? 'num' : undefined}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
