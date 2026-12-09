import { AlertTriangle, CheckCircle2, ChevronRight, HeartPulse, ShieldAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { OwnerAlert, OwnerObservation } from '../../api/types'
import {
  Badge,
  Banner,
  Card,
  EmptyState,
  FilterBar,
  GlassCard,
  LinkButton,
  MasterDetail,
  PageHeader,
  Skeleton,
  type BadgeTone,
} from '../../components/ui'
import { DISCLAIMER_ID, DRAFT_BANNER_ID, isDraftKnowledgeBase } from '../../lib/diseaseRanker'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { STATUS_LABELS, symptomText } from '../../lib/symptoms'

const TONE: Record<OwnerObservation['status'], BadgeTone> = {
  NEW: 'warn',
  SEEN: 'info',
  FORWARDED: 'ok',
  CLOSED: 'ok',
}

type KindFilter = 'ALL' | 'ALERT' | 'OBSERVATION'
type PreviewSelection =
  | { kind: 'ALERT'; item: OwnerAlert }
  | { kind: 'OBSERVATION'; item: OwnerObservation }

/** UC10 unified owner inbox: anomaly alerts (with UC9 ranked causes) + worker health observations. */
export default function OwnerHealthPage() {
  const [observations, setObservations] = useState<OwnerObservation[] | null>(null)
  const [alerts, setAlerts] = useState<OwnerAlert[] | null>(null)
  const [error, setError] = useState('')
  const [showClosed, setShowClosed] = useState(false)
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<PreviewSelection | null>(null)
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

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

  const visibleAlerts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (alerts ?? []).filter((a) => {
      if (!showClosed && a.status === 'CLOSED') return false
      if (kindFilter === 'OBSERVATION') return false
      if (!q) return true
      return (
        a.house_name.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.ranked_causes.some((c) => c.name_id.toLowerCase().includes(q))
      )
    })
  }, [alerts, showClosed, kindFilter, search])

  const sortedObs = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = (observations ?? []).filter((o) => {
      if (!showClosed && o.status === 'CLOSED') return false
      if (kindFilter === 'ALERT') return false
      if (!q) return true
      return (
        o.house_name.toLowerCase().includes(q) ||
        o.created_by_name.toLowerCase().includes(q) ||
        symptomText(o.symptoms, o.other_symptoms).toLowerCase().includes(q)
      )
    })
    return [...filtered].sort(
      (a, b) =>
        Number(b.status === 'NEW') - Number(a.status === 'NEW') ||
        b.observed_at.localeCompare(a.observed_at),
    )
  }, [observations, showClosed, kindFilter, search])

  const activePreview: PreviewSelection | null = useMemo(() => {
    if (selected) return selected
    if (visibleAlerts.length > 0) return { kind: 'ALERT', item: visibleAlerts[0] }
    if (sortedObs.length > 0) return { kind: 'OBSERVATION', item: sortedObs[0] }
    return null
  }, [selected, visibleAlerts, sortedObs])

  const detailPane = activePreview ? (
    activePreview.kind === 'ALERT' ? (
      <GlassCard stack>
        <div className="row--between">
          <span className="eyebrow">PRATINJAU PERINGATAN</span>
          <Badge tone={activePreview.item.severity === 'CRITICAL' ? 'bad' : 'warn'}>
            {activePreview.item.status === 'NEW'
              ? 'Baru'
              : STATUS_LABELS[activePreview.item.status]}
          </Badge>
        </div>
        <div>
          <h2>
            {activePreview.item.house_name} · {formatDate(activePreview.item.record_date)}
          </h2>
          <p className="muted" style={{ marginTop: 4 }}>
            {activePreview.item.summary}
          </p>
        </div>
        {activePreview.item.urgent_notice && (
          <Banner tone="error">{activePreview.item.urgent_notice}</Banner>
        )}
        {activePreview.item.ranked_causes.length > 0 && (
          <div className="stack-sm">
            <strong>Kemungkinan penyebab untuk dibahas dengan dokter hewan</strong>
            <ul className="item-list">
              {activePreview.item.ranked_causes.slice(0, 3).map((c, idx) => (
                <li key={c.code} className="row--between">
                  <span>
                    {idx + 1}. {c.name_id}
                  </span>
                  <Badge tone={c.category === 'NON_DISEASE' ? 'info' : 'warn'}>
                    {c.relative_score}%
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        <LinkButton
          to={`/pemilik/kesehatan/peringatan/${activePreview.item.id}`}
          size="lg"
          fullWidth
        >
          Buka detail &amp; tindak lanjut
        </LinkButton>
      </GlassCard>
    ) : (
      <GlassCard stack>
        <div className="row--between">
          <span className="eyebrow">PRATINJAU LAPORAN GEJALA</span>
          <Badge tone={TONE[activePreview.item.status]}>
            {activePreview.item.status === 'NEW'
              ? 'Baru'
              : STATUS_LABELS[activePreview.item.status]}
          </Badge>
        </div>
        <div>
          <h2>{activePreview.item.house_name}</h2>
          <p className="muted" style={{ marginTop: 4 }}>
            {formatDateTime(activePreview.item.observed_at)} · {activePreview.item.created_by_name}
            {activePreview.item.affected_count !== null &&
              ` · ±${formatNumber(activePreview.item.affected_count)} ekor`}
          </p>
        </div>
        <Card stack>
          <strong>Gejala terlihat</strong>
          <span>{symptomText(activePreview.item.symptoms, activePreview.item.other_symptoms)}</span>
          {activePreview.item.notes && <span className="muted">{activePreview.item.notes}</span>}
        </Card>
        <LinkButton to={`/pemilik/kesehatan/${activePreview.item.id}`} size="lg" fullWidth>
          Buka detail &amp; bagikan PDF
        </LinkButton>
      </GlassCard>
    )
  ) : (
    <GlassCard stack>
      <span className="eyebrow">PRATINJAU</span>
      <p className="muted">
        Pilih salah satu peringatan atau laporan gejala di sebelah kiri untuk melihat ringkasannya.
      </p>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC8 · UC9 · UC10 · KESEHATAN"
        title="Kesehatan & peringatan"
        subtitle="Peringatan produksi otomatis (UC8/UC9) dan laporan gejala dari pekerja untuk diteruskan ke dokter hewan."
      />

      {isDraftKnowledgeBase() && <Banner tone="warning">{DRAFT_BANNER_ID}</Banner>}
      <Banner tone="info">{DISCLAIMER_ID}</Banner>
      {error && <Banner tone="error">{error}</Banner>}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari kandang, gejala, atau penyebab…"
        chips={[
          { label: 'Semua', value: 'ALL' },
          { label: 'Peringatan produksi', value: 'ALERT' },
          { label: 'Laporan gejala', value: 'OBSERVATION' },
        ]}
        activeChip={kindFilter}
        onChipChange={(v) => setKindFilter(v as KindFilter)}
        extra={
          <label className="check" style={{ margin: 0 }}>
            <input
              type="checkbox"
              checked={showClosed}
              onChange={(e) => setShowClosed(e.target.checked)}
            />
            <span>Tampilkan yang sudah selesai</span>
          </label>
        }
      />

      {alerts === null || observations === null ? (
        <Skeleton lines={4} />
      ) : visibleAlerts.length === 0 && sortedObs.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={28} aria-hidden />}
          title="Tidak ada peringatan atau laporan terbuka"
          description="Semua peringatan produksi dan laporan kesehatan sudah ditangani."
        />
      ) : isDesktop ? (
        <MasterDetail
          list={
            <div className="stack">
              {visibleAlerts.length > 0 && (
                <section className="stack-sm" aria-labelledby="alerts-inbox-heading">
                  <div className="row">
                    <ShieldAlert size={20} aria-hidden />
                    <h2 id="alerts-inbox-heading">
                      Peringatan produksi &amp; kemungkinan penyebab ({visibleAlerts.length})
                    </h2>
                  </div>
                  {visibleAlerts.map((a) => (
                    <Link
                      key={a.id}
                      to={`/pemilik/kesehatan/peringatan/${a.id}`}
                      className="house-button"
                      onMouseEnter={() => setSelected({ kind: 'ALERT', item: a })}
                      onFocus={() => setSelected({ kind: 'ALERT', item: a })}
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
                          <strong style={{ color: 'var(--danger-700)' }}>{a.urgent_notice}</strong>
                        )}
                        {a.ranked_causes.length > 0 && (
                          <span className="muted">
                            Kemungkinan untuk dibahas:{' '}
                            {a.ranked_causes
                              .slice(0, 2)
                              .map((c) => c.name_id)
                              .join(', ')}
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
                  <div className="row">
                    <HeartPulse size={20} aria-hidden />
                    <h2 id="obs-inbox-heading">Laporan gejala pekerja ({sortedObs.length})</h2>
                  </div>
                  {sortedObs.map((o) => (
                    <Link
                      key={o.id}
                      to={`/pemilik/kesehatan/${o.id}`}
                      className="house-button"
                      onMouseEnter={() => setSelected({ kind: 'OBSERVATION', item: o })}
                      onFocus={() => setSelected({ kind: 'OBSERVATION', item: o })}
                    >
                      <span className="stack stack--tight" style={{ gap: 4 }}>
                        <span className="house-button__name">{o.house_name}</span>
                        <span className="muted">
                          {formatDateTime(o.observed_at)} · {o.created_by_name}
                          {o.affected_count !== null &&
                            ` · ±${formatNumber(o.affected_count)} ekor`}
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
            </div>
          }
          detail={detailPane}
        />
      ) : (
        <div className="stack">
          {visibleAlerts.length > 0 && (
            <section className="stack-sm" aria-labelledby="alerts-inbox-heading">
              <div className="row">
                <ShieldAlert size={20} aria-hidden />
                <h2 id="alerts-inbox-heading">
                  Peringatan produksi &amp; kemungkinan penyebab ({visibleAlerts.length})
                </h2>
              </div>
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
                      <strong style={{ color: 'var(--danger-700)' }}>{a.urgent_notice}</strong>
                    )}
                    {a.ranked_causes.length > 0 && (
                      <span className="muted">
                        Kemungkinan untuk dibahas:{' '}
                        {a.ranked_causes
                          .slice(0, 2)
                          .map((c) => c.name_id)
                          .join(', ')}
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
              <div className="row">
                <HeartPulse size={20} aria-hidden />
                <h2 id="obs-inbox-heading">Laporan gejala pekerja ({sortedObs.length})</h2>
              </div>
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
        </div>
      )}
    </div>
  )
}
