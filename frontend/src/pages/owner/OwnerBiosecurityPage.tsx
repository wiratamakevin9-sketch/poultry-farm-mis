import { Filter, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { BiosecurityHistory, House } from '../../api/types'
import AuthImage from '../../components/AuthImage'
import { Badge, Banner, Card, EmptyState, PageHeader, Select, Skeleton } from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import { BIOSECURITY_LABELS, type BiosecurityType } from '../../lib/labels'

const TYPES = Object.entries(BIOSECURITY_LABELS) as [BiosecurityType, string][]

/** UC13: Owner biosecurity history across houses + days since last disinfection. */
export default function OwnerBiosecurityPage() {
  const [houses, setHouses] = useState<House[]>([])
  const [history, setHistory] = useState<BiosecurityHistory | null>(null)
  const [houseFilter, setHouseFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<House[]>('/houses').then(setHouses).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams()
    if (houseFilter) params.set('house_id', houseFilter)
    if (typeFilter) params.set('activity_type', typeFilter)
    const qs = params.toString() ? `?${params.toString()}` : ''
    api<BiosecurityHistory>(`/biosecurity${qs}`)
      .then(setHistory)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false))
  }, [houseFilter, typeFilter])

  return (
    <div className="stack">
      <PageHeader
        title="Biosekuriti kandang"
        subtitle="Riwayat kebersihan, disinfeksi, tamu, dan vaksinasi yang sudah dilakukan."
        backTo="/pemilik/lainnya"
      />

      {error && <Banner tone="error">{error}</Banner>}

      {history && history.disinfection_status.length > 0 && (
        <section className="stack-sm" aria-labelledby="disinfection-heading">
          <h2 id="disinfection-heading" style={{ margin: 0 }}>
            Disinfeksi terakhir per kandang
          </h2>
          <div className="kpi-grid">
            {history.disinfection_status.map((d) => (
              <Card key={d.house_id} stack>
                <div className="row-between">
                  <strong>{d.house_name}</strong>
                  {d.days_since_disinfection === null ? (
                    <Badge tone="warn">Belum pernah</Badge>
                  ) : d.days_since_disinfection <= 7 ? (
                    <Badge tone="ok">Baru</Badge>
                  ) : (
                    <Badge tone="warn">Perlu cek</Badge>
                  )}
                </div>
                <div style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>
                  {d.days_since_disinfection === null
                    ? 'Belum tercatat'
                    : d.days_since_disinfection === 0
                      ? 'Hari ini'
                      : `Disinfeksi terakhir ${d.days_since_disinfection} hari lalu`}
                </div>
                {d.last_disinfection_at && (
                  <span className="muted">{formatDateTime(d.last_disinfection_at)}</span>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      <Card stack>
        <div className="row" style={{ alignItems: 'center' }}>
          <Filter size={20} aria-hidden />
          <strong>Saring riwayat</strong>
        </div>
        <div className="form-grid">
          <Select
            id="owner-bio-house"
            label="Kandang"
            value={houseFilter}
            onChange={(e) => setHouseFilter(e.target.value)}
          >
            <option value="">Semua kandang</option>
            {houses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
          <Select
            id="owner-bio-type"
            label="Jenis kegiatan"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">Semua jenis</option>
            {TYPES.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {loading ? (
        <Skeleton lines={4} />
      ) : !history || history.activities.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={28} aria-hidden />}
          title="Belum ada kegiatan biosekuriti"
          description="Kegiatan yang dicatat pekerja di HP maupun vaksinasi yang dikonfirmasi akan muncul di sini."
        />
      ) : (
        <div className="stack-sm">
          {history.activities.map((a) => (
            <Card key={`${a.source}-${a.id}`} stack>
              <div className="row-between">
                <strong>{BIOSECURITY_LABELS[a.activity_type] ?? a.activity_type}</strong>
                <Badge tone={a.source === 'VACCINATION' ? 'info' : 'neutral'}>
                  {a.source === 'VACCINATION' ? 'Dari jadwal vaksin' : 'Catatan pekerja'}
                </Badge>
              </div>
              <div className="muted">
                {a.house_name ?? 'Seluruh peternakan'} · {formatDateTime(a.performed_at)} ·{' '}
                {a.created_by_name}
              </div>
              {a.product_used && (
                <div>
                  <span className="muted">Bahan/vaksin: </span>
                  {a.product_used}
                </div>
              )}
              {a.notes && <div>{a.notes}</div>}
              {a.photo_ids.length > 0 && (
                <div className="row">
                  {a.photo_ids.map((pid) => (
                    <AuthImage
                      key={pid}
                      photoId={pid}
                      alt={`Foto ${BIOSECURITY_LABELS[a.activity_type] ?? a.activity_type}`}
                    />
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
