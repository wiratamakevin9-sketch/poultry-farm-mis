import { AlertTriangle, Database, Trash2, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import {
  Badge,
  Banner,
  Button,
  ConfirmSheet,
  GlassCard,
  PageHeader,
} from '../components/ui'
import { HEALTH_COUNT_CHANGED } from './owner/useNewHealthCount'

interface SeedResponse {
  action: 'seed_dummy'
  data_epoch: number
  summary: {
    records: number
    alerts: number
    feed_batches: number
    weather_days: number
    sales: number
    vaccinations: number
    treatments: number
    biosecurity: number
    observations: number
  }
  message: string
}

interface ResetResponse {
  action: 'reset'
  data_epoch: number
  deleted: Record<string, number>
  message: string
}

interface Props {
  backTo: string
  /** Optional hook run after seed/reset (e.g. clear worker IndexedDB and sync fresh). */
  onAfterChange?: (dataEpoch: number) => Promise<void>
}

/** Testing data utilities: add dummy data or reset all operational farm data (with warnings). */
export default function TestDataPage({ backTo, onAfterChange }: Props) {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [confirmMode, setConfirmMode] = useState<'seed' | 'reset' | null>(null)
  const [busy, setBusy] = useState<'seed' | 'reset' | null>(null)
  const [result, setResult] = useState<{
    kind: 'success' | 'error'
    text: string
    badges?: string[]
  } | null>(null)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  async function runSeed() {
    setConfirmMode(null)
    setBusy('seed')
    setResult(null)
    try {
      const res = await api<SeedResponse>('/test-data/seed-dummy', { method: 'POST' })
      if (onAfterChange) await onAfterChange(res.data_epoch)
      window.dispatchEvent(new Event(HEALTH_COUNT_CHANGED))
      setResult({
        kind: 'success',
        text: res.message,
        badges: [
          `${res.summary.records} catatan harian`,
          `${res.summary.alerts} peringatan anomali`,
          `${res.summary.feed_batches} batch pakan`,
          `${res.summary.sales} penjualan`,
          `${res.summary.vaccinations} vaksinasi`,
          `${res.summary.treatments} pengobatan`,
          `${res.summary.biosecurity} biosekuriti`,
          `${res.summary.observations} laporan ayam`,
        ],
      })
    } catch (err) {
      setResult({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(null)
    }
  }

  async function runReset() {
    setConfirmMode(null)
    setBusy('reset')
    setResult(null)
    try {
      const res = await api<ResetResponse>('/test-data/reset', { method: 'POST' })
      if (onAfterChange) await onAfterChange(res.data_epoch)
      window.dispatchEvent(new Event(HEALTH_COUNT_CHANGED))
      const totalDeleted = Object.values(res.deleted).reduce((acc, n) => acc + n, 0)
      setResult({
        kind: 'success',
        text: res.message,
        badges: [`${totalDeleted} data operasional dihapus`],
      })
    } catch (err) {
      setResult({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="PENGUJIAN & SIMULASI"
        title="Data testing"
        subtitle="Tambah data contoh atau bersihkan seluruh data operasional untuk semua pengguna di peternakan ini (pemilik dan pekerja)."
        backTo={backTo}
      />

      <Banner tone="warning">
        <strong>Peringatan:</strong> Menu ini khusus untuk pengujian dan demo. Setiap tindakan di
        sini langsung berlaku untuk <strong>pemilik dan semua pekerja</strong> di peternakan ini.
      </Banner>

      {!online && (
        <Banner tone="info">
          <span className="row" style={{ gap: 6 }}>
            <WifiOff size={18} aria-hidden />
            <span>Menu data testing membutuhkan koneksi internet.</span>
          </span>
        </Banner>
      )}

      {result && (
        <Banner tone={result.kind === 'success' ? 'success' : 'error'}>
          <div className="stack-sm">
            <span>{result.text}</span>
            {result.badges && result.badges.length > 0 && (
              <div className="chip-row">
                {result.badges.map((b) => (
                  <Badge key={b} tone="ok">
                    {b}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </Banner>
      )}

      <div className="cards-grid">
        <GlassCard stack>
          <span className="eyebrow">01 · SIMULASI DATA</span>
          <h2>Tambah data dummy</h2>
          <p className="muted">
            Mengisi data contoh selama 28 hari agar seluruh grafik, stok, penjualan, tugas hari ini,
            peringatan anomali (UC8/UC9), dan laporan kesehatan bisa langsung diuji oleh pemilik
            maupun pekerja.
          </p>
          <Banner tone="warning">
            <span className="row" style={{ gap: 6 }}>
              <AlertTriangle size={18} aria-hidden />
              <span>Data operasional saat ini akan diganti dengan data contoh baru.</span>
            </span>
          </Banner>
          <Button
            size="lg"
            fullWidth
            icon={<Database size={20} aria-hidden />}
            disabled={!online || busy !== null}
            onClick={() => setConfirmMode('seed')}
          >
            {busy === 'seed' ? 'Menambahkan data dummy…' : 'Tambah data dummy'}
          </Button>
        </GlassCard>

        <GlassCard tone="danger" stack>
          <span className="eyebrow">02 · BERSIHKAN DATA</span>
          <h2>Reset semua data</h2>
          <p className="muted">
            Menghapus permanen seluruh catatan harian, stok, penjualan, pembeli, batch pakan, cuaca,
            biosekuriti, jadwal vaksinasi, pengobatan, laporan kesehatan, foto, peringatan, konflik,
            dan riwayat asisten AI milik pemilik maupun pekerja.
          </p>
          <p className="muted">
            Akun pengguna (pemilik &amp; pekerja), profil peternakan, serta daftar kandang &amp;
            flock tetap disimpan agar langsung bisa dipakai lagi.
          </p>
          <Button
            variant="danger-solid"
            size="lg"
            fullWidth
            icon={<Trash2 size={20} aria-hidden />}
            disabled={!online || busy !== null}
            onClick={() => setConfirmMode('reset')}
          >
            {busy === 'reset' ? 'Menghapus semua data…' : 'Reset semua data'}
          </Button>
        </GlassCard>
      </div>

      <ConfirmSheet
        open={confirmMode === 'seed'}
        title="Peringatan: Tambah data dummy?"
        message="Data operasional yang ada saat ini akan diganti dengan data dummy 28 hari untuk pemilik dan seluruh pekerja di peternakan ini. Yakin ingin melanjutkan?"
        confirmLabel="Ya, tambah data dummy"
        onConfirm={runSeed}
        onCancel={() => setConfirmMode(null)}
      />

      <ConfirmSheet
        open={confirmMode === 'reset'}
        title="Peringatan: Reset semua data?"
        message="Semua catatan harian, stok, penjualan, jadwal, laporan kesehatan, foto, dan peringatan milik pemilik maupun pekerja di peternakan ini akan dihapus permanen dan tidak bisa dikembalikan. Akun dan kandang tetap tersimpan. Yakin ingin melanjutkan?"
        confirmLabel="Ya, reset semua data"
        danger
        onConfirm={runReset}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  )
}
