import { CheckCircle2, CloudUpload, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useWorker } from '../sync/WorkerContext'
import { Button } from './ui'

function timeAgo(iso: string | null): string {
  if (!iso) return 'belum pernah'
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.round(hours / 24)} hari lalu`
}

/** Always visible for workers: connection chip, queue count, and "Kirim data" button (PRD §7.1). */
export default function SyncStatus() {
  const { sync } = useWorker()
  const hasWaiting = sync.pending > 0 || sync.pendingPhotos > 0
  return (
    <div className="sync-status" role="status" aria-live="polite">
      <div className="sync-status__info">
        <span
          className={`sync-status__chip ${
            sync.online ? 'sync-status__chip--online' : 'sync-status__chip--offline'
          }`}
        >
          {sync.online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
          <span>{sync.online ? 'Online' : 'Tidak ada sinyal'}</span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {hasWaiting ? <CloudUpload size={18} aria-hidden /> : <CheckCircle2 size={18} aria-hidden />}
          <span>
            {sync.pending > 0 ? `${sync.pending} data menunggu dikirim` : 'Semua data terkirim'}
            {sync.pendingPhotos > 0 && ` · ${sync.pendingPhotos} foto menunggu`}
          </span>
        </span>
        <span className="sync-status__time">Terakhir kirim: {timeAgo(sync.lastSyncAt)}</span>
      </div>
      <Button
        type="button"
        variant="secondary"
        className="sync-status__btn"
        icon={<RefreshCw size={18} aria-hidden />}
        onClick={() => sync.sync()}
        disabled={sync.syncing}
      >
        {sync.syncing ? 'Mengirim…' : 'Kirim data'}
      </Button>
    </div>
  )
}
