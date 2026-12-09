import { CheckCircle2, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { OwnerObservation } from '../../api/types'
import { Badge, Banner, EmptyState, Skeleton, type BadgeTone } from '../../components/ui'
import { formatDateTime, formatNumber } from '../../lib/format'
import { STATUS_LABELS, symptomText } from '../../lib/symptoms'

const TONE: Record<OwnerObservation['status'], BadgeTone> = {
  NEW: 'warn',
  SEEN: 'info',
  FORWARDED: 'ok',
  CLOSED: 'ok',
}

export default function OwnerHealthPage() {
  const [observations, setObservations] = useState<OwnerObservation[] | null>(null)
  const [error, setError] = useState('')
  const [showClosed, setShowClosed] = useState(false)

  useEffect(() => {
    api<OwnerObservation[]>('/health-observations').then(setObservations, (err) =>
      setError((err as Error).message),
    )
  }, [])

  const visible = observations?.filter((o) => showClosed || o.status !== 'CLOSED') ?? []
  const sorted = [...visible].sort(
    (a, b) =>
      Number(b.status === 'NEW') - Number(a.status === 'NEW') ||
      b.observed_at.localeCompare(a.observed_at),
  )

  return (
    <div className="stack">
      <div>
        <h1 style={{ marginBottom: 4 }}>Kesehatan ayam</h1>
        <p className="muted" style={{ margin: 0 }}>
          Laporan dari pekerja. Buka laporan untuk meneruskannya ke dokter hewan sebagai PDF.
        </p>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <label className="check">
        <input
          type="checkbox"
          checked={showClosed}
          onChange={(e) => setShowClosed(e.target.checked)}
        />
        <span>Tampilkan yang sudah selesai</span>
      </label>

      {observations === null ? (
        <Skeleton lines={3} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={28} aria-hidden />}
          title="Tidak ada laporan yang perlu ditindaklanjuti"
          description="Semua laporan kesehatan sudah ditangani."
        />
      ) : (
        <div>
          {sorted.map((o) => (
            <Link key={o.id} to={`/pemilik/kesehatan/${o.id}`} className="house-button">
              <span className="stack stack--tight" style={{ gap: 4 }}>
                <span className="house-button__name">{o.house_name}</span>
                <span className="muted">
                  {formatDateTime(o.observed_at)} · {o.created_by_name}
                  {o.affected_count !== null && ` · ±${formatNumber(o.affected_count)} ekor`}
                </span>
                <span>{symptomText(o.symptoms, o.other_symptoms)}</span>
              </span>
              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <Badge tone={TONE[o.status]}>
                  {o.status === 'NEW' ? 'Baru' : STATUS_LABELS[o.status]}
                </Badge>
                <ChevronRight size={20} aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
