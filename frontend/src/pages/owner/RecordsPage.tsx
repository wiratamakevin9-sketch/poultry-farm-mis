import { Camera, Filter, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { House, OwnerRecord, ServerPhoto } from '../../api/types'
import AuthImage from '../../components/AuthImage'
import { Banner, Button, Card, ConfirmSheet, EmptyState, Select, Skeleton } from '../../components/ui'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { TRAY_LABELS } from '../../lib/labels'

export default function RecordsPage() {
  const today = farmDate()
  const [houses, setHouses] = useState<House[]>([])
  const [houseId, setHouseId] = useState('')
  const [dateFrom, setDateFrom] = useState(addDays(today, -13))
  const [dateTo, setDateTo] = useState(today)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [records, setRecords] = useState<OwnerRecord[] | null>(null)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [viewing, setViewing] = useState<{ record: OwnerRecord; photos: ServerPhoto[] } | null>(
    null,
  )
  const [pendingDelete, setPendingDelete] = useState<OwnerRecord | null>(null)

  async function showPhotos(record: OwnerRecord) {
    const params = new URLSearchParams({
      house_id: record.house_id,
      record_date: record.record_date,
    })
    try {
      setViewing({ record, photos: await api<ServerPhoto[]>(`/photos?${params}`) })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  const load = useCallback(async () => {
    const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo })
    if (houseId) params.set('house_id', houseId)
    try {
      setRecords(await api<OwnerRecord[]>(`/records?${params}`))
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

  return (
    <div className="stack">
      <div className="row row--between">
        <h1 style={{ margin: 0 }}>Catatan harian</h1>
        <Button
          variant="secondary"
          icon={<Filter size={20} aria-hidden />}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          Saring
        </Button>
      </div>

      {filtersOpen && (
        <Card stack>
          <Select
            id="records-house-filter"
            label="Kandang"
            value={houseId}
            onChange={(e) => setHouseId(e.target.value)}
          >
            <option value="">Semua kandang</option>
            {houses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
          <div className="grid-2">
            <label>
              Dari
              <input
                type="date"
                value={dateFrom}
                max={dateTo}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </label>
            <label>
              Sampai
              <input
                type="date"
                value={dateTo}
                min={dateFrom}
                max={today}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </label>
          </div>
        </Card>
      )}

      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      {viewing && (
        <Card stack aria-label="Foto tray">
          <div className="row row--between">
            <h2 style={{ margin: 0 }}>
              Foto tray · {viewing.record.house_name}, {formatDate(viewing.record.record_date)}
            </h2>
            <Button variant="secondary" onClick={() => setViewing(null)}>
              Tutup
            </Button>
          </div>
          <div className="photo-grid">
            {viewing.photos.map((photo) => {
              const label = photo.tray_category ? TRAY_LABELS[photo.tray_category] : 'Foto'
              return (
                <figure key={photo.id}>
                  <AuthImage photoId={photo.id} alt={label} />
                  <figcaption className="muted">
                    {label}
                    {photo.label_count !== null && ` · ${formatNumber(photo.label_count)} butir`}
                  </figcaption>
                </figure>
              )
            })}
          </div>
        </Card>
      )}

      {records === null ? (
        <Skeleton lines={4} />
      ) : records.length === 0 ? (
        <EmptyState
          title="Belum ada catatan pada periode ini"
          description="Ubah saringan tanggal atau tunggu pekerja mengirim catatan harian."
        />
      ) : (
        <>
          {/* Cards on phones (PRD §7.4) */}
          <div className="mobile-only stack">
            {records.map((r) => {
              const totalEggs = r.eggs_good + r.eggs_cracked + r.eggs_rejected + r.eggs_dirty
              return (
                <Card key={r.id} stack>
                  <div className="row row--between">
                    <strong>
                      {r.house_name} · {formatDate(r.record_date)}
                    </strong>
                    <span className="muted">{r.updated_by_name}</span>
                  </div>
                  <div className="preview">
                    <div>
                      <span className="muted">Telur</span>
                      <strong>{formatNumber(totalEggs)}</strong>
                    </div>
                    <div>
                      <span className="muted">HDP</span>
                      <strong>{formatNumber(r.hdp, 1)}%</strong>
                    </div>
                    <div>
                      <span className="muted">Mati / Afkir</span>
                      <strong>
                        {formatNumber(r.dead)} / {formatNumber(r.culled)}
                      </strong>
                    </div>
                  </div>
                  <span className="muted">
                    Pakan/ekor: {formatNumber(r.feed_per_bird_g, 1)} g · Kirim:{' '}
                    {formatDateTime(r.server_updated_at)}
                  </span>
                  {r.weather && (
                    <span className="muted">
                      Cuaca:{' '}
                      {r.weather.temp_min_c != null && r.weather.temp_max_c != null
                        ? `${formatNumber(r.weather.temp_min_c, 0)}–${formatNumber(r.weather.temp_max_c, 0)}°C`
                        : '–'}
                      {r.weather.rain_mm != null && ` · hujan ${formatNumber(r.weather.rain_mm, 1)} mm`}
                    </span>
                  )}
                  <div className="row">
                    {r.photo_count > 0 && (
                      <Button
                        variant="secondary"
                        icon={<Camera size={18} aria-hidden />}
                        onClick={() => showPhotos(r)}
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
            })}
          </div>

          {/* Table on >= 768px */}
          <Card className="desktop-only table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Kandang</th>
                  <th className="num">Telur</th>
                  <th className="num">HDP</th>
                  <th className="num">Pakan/ekor</th>
                  <th className="num">Mati</th>
                  <th className="num">Afkir</th>
                  <th>Diisi oleh</th>
                  <th>Cuaca</th>
                  <th>Terkirim</th>
                  <th>Foto</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.record_date)}</td>
                    <td>{r.house_name}</td>
                    <td className="num">
                      {formatNumber(r.eggs_good + r.eggs_cracked + r.eggs_rejected + r.eggs_dirty)}
                    </td>
                    <td className="num">{formatNumber(r.hdp, 1)}%</td>
                    <td className="num">{formatNumber(r.feed_per_bird_g, 1)} g</td>
                    <td className="num">{formatNumber(r.dead)}</td>
                    <td className="num">{formatNumber(r.culled)}</td>
                    <td>{r.updated_by_name}</td>
                    <td>
                      {r.weather && r.weather.temp_max_c != null
                        ? `${formatNumber(r.weather.temp_max_c, 0)}°C${
                            r.weather.rain_mm != null ? ` / ${formatNumber(r.weather.rain_mm, 1)}mm` : ''
                          }`
                        : '–'}
                    </td>
                    <td>{formatDateTime(r.server_updated_at)}</td>
                    <td>
                      {r.photo_count > 0 ? (
                        <Button variant="secondary" onClick={() => showPhotos(r)}>
                          Lihat ({r.photo_count})
                        </Button>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td>
                      <Button
                        variant="danger"
                        onClick={() => setPendingDelete(r)}
                        aria-label={`Hapus catatan ${r.house_name} ${formatDate(r.record_date)}`}
                      >
                        Hapus
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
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
