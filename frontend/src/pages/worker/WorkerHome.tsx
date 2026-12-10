import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  ClipboardEdit,
  FlaskConical,
  HeartPulse,
  Mic,
  ShieldCheck,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Badge,
  Banner,
  EmptyState,
  GlassCard,
  StickyPanel,
  type BadgeTone,
} from '../../components/ui'
import type { LocalRecord } from '../../db/db'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate, formatNumber } from '../../lib/format'
import { useWorker } from '../../sync/WorkerContext'
import TodayPanel from './TodayPanel'

const STATUS: Record<LocalRecord['sync_status'], { text: string; tone: BadgeTone }> = {
  pending: { text: 'Menunggu dikirim', tone: 'warn' },
  synced: { text: 'Sudah terkirim', tone: 'ok' },
  rejected: { text: 'Perlu diperbaiki', tone: 'bad' },
  conflict: { text: 'Data bentrok', tone: 'bad' },
}

export default function WorkerHome() {
  const { user, db, sync } = useWorker()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const today = farmDate()
  const yesterday = addDays(today, -1)
  const day = params.get('tanggal') === 'kemarin' ? yesterday : today
  const saved = (location.state as { saved?: string } | null)?.saved

  const houses = useLiveQuery(
    async () => (await db.houses.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [db],
  )
  const records = useLiveQuery(
    () => db.records.filter((r) => r.record_date === day).toArray(),
    [db, day],
  )
  const dayAlerts = useLiveQuery(
    () => db.alerts.where('record_date').equals(day).toArray(),
    [db, day],
    [],
  )
  const byHouse = new Map((records ?? []).map((r) => [r.house_id, r]))
  const alertByHouse = new Map(dayAlerts.map((a) => [a.house_id, a]))
  const firstActive = houses?.find((h) => h.active_flock)

  const quickActionsAside = (
    <>
      <TodayPanel />
      <GlassCard stack aria-label="Menu cepat">
        <span className="eyebrow">AKSI CEPAT</span>
        <h2>Kegiatan kandang</h2>
        <div className="action-grid">
          <button
            type="button"
            className="action-tile"
            disabled={!firstActive}
            onClick={() => firstActive && navigate(`/catat/${firstActive.id}/${day}`)}
          >
            <span className="action-tile__icon">
              <ClipboardEdit size={24} aria-hidden />
            </span>
            <span>Catat telur &amp; pakan</span>
          </button>
          <Link className="action-tile" to="/kesehatan">
            <span className="action-tile__icon">
              <HeartPulse size={24} aria-hidden />
            </span>
            <span>Lapor ayam sakit</span>
          </Link>
          <Link className="action-tile" to="/biosekuriti">
            <span className="action-tile__icon">
              <ShieldCheck size={24} aria-hidden />
            </span>
            <span>Catat kebersihan</span>
          </Link>
          <Link className="action-tile" to="/buku">
            <span className="action-tile__icon">
              <BookOpen size={24} aria-hidden />
            </span>
            <span>Foto buku catatan</span>
          </Link>
          <Link className="action-tile" to="/suara">
            <span className="action-tile__icon">
              <Mic size={24} aria-hidden />
            </span>
            <span>Catatan suara</span>
          </Link>
          <Link className="action-tile" to="/testing-data">
            <span className="action-tile__icon">
              <FlaskConical size={24} aria-hidden />
            </span>
            <span>Data testing</span>
          </Link>
          {sync.conflicts > 0 && (
            <Link className="action-tile" to="/konflik">
              <span className="action-tile__icon">
                <AlertTriangle size={24} aria-hidden />
              </span>
              <span>Data bentrok ({sync.conflicts})</span>
            </Link>
          )}
        </div>
      </GlassCard>
    </>
  )

  return (
    <div className="stack">
      <GlassCard className="hero-card">
        <div className="stack-sm" style={{ gap: 6 }}>
          <span className="eyebrow">BERANDA PEKERJA · {formatDate(today)}</span>
          <h1>Halo, {user.full_name}</h1>
          <p className="muted">
            Pilih kegiatan atau ketuk kandang di bawah untuk mencatat data harian.
          </p>
        </div>
        <div className="row">
          <Badge tone={sync.online ? 'ok' : 'warn'}>
            {sync.online ? 'Terhubung' : 'Mode offline'}
          </Badge>
          {sync.pending > 0 && <Badge tone="warn">{sync.pending} menunggu kirim</Badge>}
        </div>
      </GlassCard>

      {saved && (
        <Banner tone="success">
          Data {saved} tersimpan di HP.{' '}
          {sync.online ? 'Sedang dikirim ke server.' : 'Akan dikirim saat ada sinyal.'}
        </Banner>
      )}
      {sync.error && <Banner tone="error">{sync.error}</Banner>}
      {sync.conflicts > 0 && (
        <Banner tone="warning">
          Ada {sync.conflicts} data yang bentrok dengan pekerja lain.{' '}
          <Link className="tap-link" to="/konflik">
            Selesaikan sekarang
          </Link>
        </Banner>
      )}

      <StickyPanel aside={quickActionsAside}>
        <section className="stack-sm">
          <div className="row--between">
            <div>
              <span className="eyebrow">DAFTAR KANDANG</span>
              <h2>Kandang</h2>
            </div>
          </div>

          <div className="segmented" role="group" aria-label="Pilih tanggal">
            <button type="button" aria-pressed={day === today} onClick={() => setParams({})}>
              <span>Hari ini</span>
              <small>{formatDate(today)}</small>
            </button>
            <button
              type="button"
              aria-pressed={day === yesterday}
              onClick={() => setParams({ tanggal: 'kemarin' })}
            >
              <span>Kemarin</span>
              <small>{formatDate(yesterday)}</small>
            </button>
          </div>

          {houses && houses.length === 0 && (
            <EmptyState
              title="Daftar kandang belum ada di HP ini"
              description="Sambungkan ke internet sekali, lalu tekan tombol Kirim data di atas."
            />
          )}

          <div className="stack-sm">
            {houses?.map((house) => {
              const record = byHouse.get(house.id)
              const alert = alertByHouse.get(house.id)
              const status = record ? STATUS[record.sync_status] : null
              const flock = house.active_flock
              return (
                <button
                  key={house.id}
                  type="button"
                  className="house-button"
                  disabled={!flock}
                  onClick={() => navigate(`/catat/${house.id}/${day}`)}
                >
                  <span className="stack stack--tight" style={{ gap: 4 }}>
                    <span className="house-button__name">{house.name}</span>
                    <span className="muted">
                      {flock
                        ? `${formatNumber(flock.live_birds)} ekor hidup`
                        : 'Belum ada flock aktif'}
                    </span>
                    {house.withdrawal_until && (
                      <Badge tone="bad">
                        Masa henti obat s/d {formatDate(house.withdrawal_until)}
                      </Badge>
                    )}
                    {alert && (
                      <Badge tone={alert.severity === 'CRITICAL' ? 'bad' : 'warn'}>
                        Peringatan: {alert.summary}
                      </Badge>
                    )}
                  </span>
                  <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    {status ? (
                      <Badge tone={status.tone}>{status.text}</Badge>
                    ) : (
                      flock && <Badge tone="neutral">Belum diisi</Badge>
                    )}
                    <ChevronRight size={20} aria-hidden />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </StickyPanel>
    </div>
  )
}
