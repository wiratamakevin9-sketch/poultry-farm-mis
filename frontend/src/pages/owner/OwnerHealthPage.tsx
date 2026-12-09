import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { OwnerAlert, OwnerObservation } from '../../api/types'
import { Badge, Banner, EmptyState, Skeleton, type BadgeTone } from '../../components/ui'
import { DISCLAIMER_ID, DRAFT_BANNER_ID, isDraftKnowledgeBase } from '../../lib/diseaseRanker'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { STATUS_LABELS, symptomText } from '../../lib/symptoms'

const TONE: Record<OwnerObservation['status'], BadgeTone> = {
  NEW: 'warn',
  SEEN: 'info',
  FORWARDED: 'ok',
  CLOSED: 'ok',
}

/** UC10 unified owner inbox: anomaly alerts (with UC9 ranked causes) + worker health observations. */
export default function OwnerHealthPage() {
  const [observations, setObservations] = useState<OwnerObservation[] | null>(null)
  const [alerts, setAlerts] = useState<OwnerAlert[] | null>(null)
  const [error, setError] = useState('')
  const [showClosed, setShowClosed] = useState(false)

  useEffect(() => {
    Promise.all([
      api<OwnerObservation[]>('/health-observations'),
      api<OwnerAlert[]>('/alerts'),
    ]).then(
      ([obs, al]) => {
        setObservations(obs)
        setAlerts(al)
      },
      (err) => setError((err as Error).message),
    )
  }, [])

  const visibleAlerts = alerts?.filter((a) => showClosed || a.status !== 'CLOSED') ?? []
  const visibleObs = observations?.filter((o) => showClosed || o.status !== 'CLOSED') ?? []
  const sortedObs = [...visibleObs].sort(
    (a, b) =>
      Number(b.status === 'NEW') - Number(a.status === 'NEW') ||
      b.observed_at.localeCompare(a.observed_at),
  )

  return (
    <div className="stack">
      <div>
        <h1 style={{ marginBottom: 4 }}>Kesehatan &amp; peringatan</h1>
        <p className="muted" style={{ margin: 0 }}>
          Peringatan produksi otomatis (UC8/UC9) dan laporan gejala dari pekerja untuk diteruskan ke
          dokter hewan.
        </p>
      </div>

      {isDraftKnowledgeBase() && <Banner tone="warning">{DRAFT_BANNER_ID}</Banner>}
      <Banner tone="info">{DISCLAIMER_ID}</Banner>
      {error && <Banner tone="error">{error}</Banner>}

      <label className="check">
        <input
          type="checkbox"
          checked={showClosed}
          onChange={(e) => setShowClosed(e.target.checked)}
        />
        <span>Tampilkan yang sudah selesai</span>
      </label>

      {alerts === null || observations === null ? (
        <Skeleton lines={4} />
      ) : visibleAlerts.length === 0 && sortedObs.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={28} aria-hidden />}
          title="Tidak ada peringatan atau laporan terbuka"
          description="Semua peringatan produksi dan laporan kesehatan sudah ditangani."
        />
      ) : (
        <>
          {visibleAlerts.length > 0 && (
            <section className="stack-sm" aria-labelledby="alerts-inbox-heading">
              <h2 id="alerts-inbox-heading" style={{ margin: 0 }}>
                Peringatan produksi &amp; kemungkinan penyebab ({visibleAlerts.length})
              </h2>
              {visibleAlerts.map((a) => (
                <Link
                  key={a.id}
                  to={`/pemilik/kesehatan/peringatan/${a.id}`}
                  className="house-button"
                >
                  <span className="stack stack--tight" style={{ gap: 4 }}>
                    <span className="house-button__name">
                      <AlertTriangle
                        size={18}
                        aria-hidden
                        style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                      />
                      {a.house_name} · {formatDate(a.record_date)}
                    </span>
                    <span>{a.summary}</span>
                    {a.urgent_notice && (
                      <strong style={{ color: 'var(--color-danger)' }}>{a.urgent_notice}</strong>
                    )}
                    {a.ranked_causes.length > 0 && (
                      <span className="muted">
                        Kemungkinan untuk dibahas: {a.ranked_causes.slice(0, 2).map((c) => c.name_id).join(', ')}
                      </span>
                    )}
                  </span>
                  <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <Badge tone={a.severity === 'CRITICAL' ? 'bad' : 'warn'}>
                      {a.status === 'NEW' ? 'Baru' : STATUS_LABELS[a.status]}
                    </Badge>
                    <ChevronRight size={20} aria-hidden />
                  </span>
                </Link>
              ))}
            </section>
          )}

          {sortedObs.length > 0 && (
            <section className="stack-sm" aria-labelledby="obs-inbox-heading">
              <h2 id="obs-inbox-heading" style={{ margin: 0 }}>
                Laporan gejala pekerja ({sortedObs.length})
              </h2>
              {sortedObs.map((o) => (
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
            </section>
          )}
        </>
      )}
    </div>
  )
}
