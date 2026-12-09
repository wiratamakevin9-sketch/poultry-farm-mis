import { Camera, CloudSun, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { House, OwnerRecord, ServerPhoto } from '../../api/types'
import AuthImage from '../../components/AuthImage'
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  DataTable,
  EmptyState,
  FilterBar,
  GlassCard,
  PageHeader,
  Skeleton,
  StickyPanel,
} from '../../components/ui'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { TRAY_LABELS } from '../../lib/labels'

export default function RecordsPage() {
  const today = farmDate()
  const [houses, setHouses] = useState<House[]>([])
  const [houseId, setHouseId] = useState('')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState(addDays(today, -13))
  const [dateTo, setDateTo] = useState(today)
  const [records, setRecords] = useState<OwnerRecord[] | null>(null)
  const [selected, setSelected] = useState<OwnerRecord | null>(null)
  const [photos, setPhotos] = useState<ServerPhoto[]>([])
  const [loadingPhotos, setLoadingPhotos] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<OwnerRecord | null>(null)

  const openDetail = useCallback(async (record: OwnerRecord) => {
    setSelected(record)
    setPhotos([])
    if (record.photo_count === 0) return
    setLoadingPhotos(true)
    const params = new URLSearchParams({
      house_id: record.house_id,
      record_date: record.record_date,
    })
    try {
      setPhotos(await api<ServerPhoto[]>(`/photos?${params}`))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setLoadingPhotos(false)
    }
  }, [])

  const load = useCallback(async () => {
    const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo })
    if (houseId) params.set('house_id', houseId)
    try {
      const list = await api<OwnerRecord[]>(`/records?${params}`)
      setRecords(list)
      setSelected((prev) => (prev ? list.find((x) => x.id === prev.id) ?? list[0] ?? null : list[0] ?? null))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [houseId, dateFrom, dateTo])

  useEffect(() => {
    api<House[]>('/houses').then(setHouses, () => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function confirmRemove() {
    if (!pendingDelete) return
    const record = pendingDelete
    setPendingDelete(null)
    const label = `${record.house_name}, ${formatDate(record.record_date)}`
    setMessage(null)
    try {
      await api(`/records/${record.id}`, { method: 'DELETE' })
      await load()
      setMessage({ kind: 'success', text: `Catatan ${label} dihapus.` })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  const filtered = (records ?? []).filter((r) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.house_name.toLowerCase().includes(q) ||
      r.updated_by_name.toLowerCase().includes(q) ||
      r.notes.toLowerCase().includes(q)
    )
  })

  const detailPanel = selected ? (
    <GlassCard stack aria-label="Rincian catatan">
      <div className="row-between">
        <span className="eyebrow">RINCIAN CATATAN</span>
        <Badge tone="ok">HDP {formatNumber(selected.hdp, 1)}%</Badge>
      </div>
      <h2>
        {selected.house_name} · {formatDate(selected.record_date)}
      </h2>
      <div className="preview">
        <div>
          <span className="muted">Total telur</span>
          <strong>
            {formatNumber(
              selected.eggs_good +
                selected.eggs_cracked +
                selected.eggs_dirty +
                selected.eggs_rejected,
            )}
          </strong>
        </div>
        <div>
          <span className="muted">Pakan / ekor</span>
          <strong>{formatNumber(selected.feed_per_bird_g, 1)} g</strong>
        </div>
        <div>
          <span className="muted">Mati / Afkir</span>
          <strong>
            {formatNumber(selected.dead)} / {formatNumber(selected.culled)}
          </strong>
        </div>
      </div>

      <div className="stack-sm">
        <div className="row-between">
          <span className="muted">Bagus / Retak / Kotor / Afkir</span>
          <strong className="tabular">
            {formatNumber(selected.eggs_good)} / {formatNumber(selected.eggs_cracked)} /{' '}
            {formatNumber(selected.eggs_dirty)} / {formatNumber(selected.eggs_rejected)}
          </strong>
        </div>
        <div className="row-between">
          <span className="muted">Total pakan</span>
          <strong className="tabular">{formatNumber(Number(selected.feed_kg), 1)} kg</strong>
        </div>
        <div className="row-between">
          <span className="muted">Diisi oleh</span>
          <span>{selected.updated_by_name}</span>
        </div>
        <div className="row-between">
          <span className="muted">Terkirim</span>
          <span>{formatDateTime(selected.server_updated_at)}</span>
        </div>
        {selected.weather && (
          <div className="row-between">
            <span className="muted">Cuaca</span>
            <Badge tone="info" icon={<CloudSun size={14} aria-hidden />}>
              {selected.weather.temp_min_c != null && selected.weather.temp_max_c != null
                ? `${formatNumber(selected.weather.temp_min_c, 0)}–${formatNumber(selected.weather.temp_max_c, 0)}°C`
                : '–'}
              {selected.weather.rain_mm != null
                ? ` · hujan ${formatNumber(selected.weather.rain_mm, 1)} mm`
                : ''}
            </Badge>
          </div>
        )}
        {selected.notes && (
          <div className="muted">
            Catatan: <strong>{selected.notes}</strong>
          </div>
        )}
      </div>

      {selected.photo_count > 0 && (
        <div className="stack-sm" aria-label="Foto tray">
          <div className="row-between">
            <strong>Foto tray ({selected.photo_count})</strong>
            {photos.length === 0 && !loadingPhotos && (
              <Button
                variant="secondary"
                icon={<Camera size={16} aria-hidden />}
                onClick={() => openDetail(selected)}
              >
                Muat foto
              </Button>
            )}
          </div>
          {loadingPhotos && <Skeleton lines={2} />}
          {photos.map((photo) => {
            const label = photo.tray_category ? TRAY_LABELS[photo.tray_category] : 'Foto'
            return (
              <figure key={photo.id} style={{ margin: 0 }} className="stack-sm">
                <AuthImage photoId={photo.id} alt={label} />
                <figcaption className="muted">
                  {label}
                  {photo.label_count !== null && ` · ${formatNumber(photo.label_count)} butir`}
                </figcaption>
              </figure>
            )
          })}
        </div>
      )}

      <Button
        variant="danger"
        fullWidth
        icon={<Trash2 size={18} aria-hidden />}
        aria-label={`Hapus catatan ${selected.house_name} ${formatDate(selected.record_date)}`}
        onClick={() => setPendingDelete(selected)}
      >
        Hapus catatan
      </Button>
    </GlassCard>
  ) : (
    <GlassCard>
      <p className="muted">Pilih salah satu catatan di sebelah kiri untuk melihat rinciannya.</p>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="01 · ARSIP DATA HARIAN"
        title="Catatan harian"
        subtitle="Klik baris catatan untuk melihat rincian telur, cuaca, dan foto tray di panel kanan."
      />

      <Card stack>
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kandang, pekerja, atau catatan…"
          searchLabel="Cari catatan harian"
          activeChip={houseId}
          onChipChange={setHouseId}
          chips={[
            { value: '', label: 'Semua kandang' },
            ...houses.map((h) => ({ value: h.id, label: h.name })),
          ]}
          extra={
            <div className="row">
              <label className="inline-label">
                <span className="muted">Dari</span>
                <input
                  type="date"
                  value={dateFrom}
                  max={dateTo}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>
              <label className="inline-label">
                <span className="muted">Sampai</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom}
                  max={today}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>
            </div>
          }
        />
      </Card>

      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      {records === null ? (
        <Skeleton lines={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada catatan pada periode ini"
          description="Ubah saringan tanggal atau tunggu pekerja mengirim catatan harian."
        />
      ) : (
        <StickyPanel aside={detailPanel}>
          <DataTable
            rows={filtered}
            rowKey={(r) => r.id}
            selectedKey={selected?.id}
            onSelectRow={(r) => openDetail(r)}
            columns={[
              { key: 'date', header: 'Tanggal', render: (r) => formatDate(r.record_date) },
              { key: 'house', header: 'Kandang', render: (r) => <strong>{r.house_name}</strong> },
              {
                key: 'eggs',
                header: 'Telur',
                align: 'right',
                render: (r) =>
                  formatNumber(r.eggs_good + r.eggs_cracked + r.eggs_rejected + r.eggs_dirty),
              },
              {
                key: 'hdp',
                header: 'HDP',
                align: 'right',
                render: (r) => <Badge tone="ok">{formatNumber(r.hdp, 1)}%</Badge>,
              },
              {
                key: 'feed',
                header: 'Pakan/ekor',
                align: 'right',
                render: (r) => `${formatNumber(r.feed_per_bird_g, 1)} g`,
              },
              { key: 'dead', header: 'Mati', align: 'right', render: (r) => formatNumber(r.dead) },
              {
                key: 'photo',
                header: 'Foto',
                render: (r) =>
                  r.photo_count > 0 ? (
                    <Button
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation()
                        openDetail(r)
                      }}
                    >
                      Lihat ({r.photo_count})
                    </Button>
                  ) : (
                    '–'
                  ),
              },
            ]}
            renderMobileCard={(r) => {
              const totalEggs = r.eggs_good + r.eggs_cracked + r.eggs_rejected + r.eggs_dirty
              return (
                <Card stack>
                  <div className="row-between">
                    <strong>
                      {r.house_name} · {formatDate(r.record_date)}
                    </strong>
                    <Badge tone="ok">HDP {formatNumber(r.hdp, 1)}%</Badge>
                  </div>
                  <div className="preview">
                    <div>
                      <span className="muted">Telur</span>
                      <strong>{formatNumber(totalEggs)}</strong>
                    </div>
                    <div>
                      <span className="muted">Pakan/ekor</span>
                      <strong>{formatNumber(r.feed_per_bird_g, 1)} g</strong>
                    </div>
                    <div>
                      <span className="muted">Mati / Afkir</span>
                      <strong>
                        {formatNumber(r.dead)} / {formatNumber(r.culled)}
                      </strong>
                    </div>
                  </div>
                  <div className="muted">
                    Diisi {r.updated_by_name} · {formatDateTime(r.server_updated_at)}
                  </div>
                  <div className="row">
                    {r.photo_count > 0 && (
                      <Button
                        variant="secondary"
                        icon={<Camera size={18} aria-hidden />}
                        onClick={() => openDetail(r)}
                      >
                        Foto ({r.photo_count})
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      icon={<Trash2 size={18} aria-hidden />}
                      aria-label={`Hapus catatan ${r.house_name} ${formatDate(r.record_date)}`}
                      onClick={() => setPendingDelete(r)}
                    >
                      Hapus
                    </Button>
                  </div>
                </Card>
              )
            }}
          />
        </StickyPanel>
      )}

      <ConfirmSheet
        open={pendingDelete !== null}
        title="Hapus catatan ini?"
        message={
          pendingDelete
            ? `Hapus catatan ${pendingDelete.house_name}, ${formatDate(pendingDelete.record_date)}? Data tetap tersimpan sebagai arsip.`
            : ''
        }
        confirmLabel="Ya, hapus"
        danger
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
