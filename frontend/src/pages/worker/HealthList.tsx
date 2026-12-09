import { useLiveQuery } from 'dexie-react-hooks'
import { HeartPulse, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  EmptyState,
  LinkButton,
  PageHeader,
  type BadgeTone,
} from '../../components/ui'
import type { LocalObservation } from '../../db/db'
import { removeObservation } from '../../db/observations'
import { formatDateTime } from '../../lib/format'
import { STATUS_LABELS, symptomText } from '../../lib/symptoms'
import { useWorker } from '../../sync/WorkerContext'

function statusOf(o: LocalObservation): { text: string; tone: BadgeTone } {
  if (o.sync_status === 'pending') return { text: 'Menunggu dikirim', tone: 'warn' }
  if (o.sync_status === 'rejected') return { text: 'Ditolak', tone: 'bad' }
  const status = o.status ?? 'NEW'
  if (status === 'NEW') return { text: 'Terkirim, belum dilihat', tone: 'info' }
  return { text: STATUS_LABELS[status], tone: 'ok' }
}

export default function HealthList() {
  const { db, sync } = useWorker()
  const location = useLocation()
  const saved = (location.state as { saved?: boolean } | null)?.saved
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const houses = useLiveQuery(() => db.houses.toArray(), [db], [])
  const observations = useLiveQuery(
    () => db.observations.orderBy('observed_at').reverse().toArray(),
    [db],
  )
  const houseName = (id: string) => houses.find((h) => h.id === id)?.name ?? 'Kandang'

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC4 · KESEHATAN AYAM"
        title="Laporan kesehatan"
        subtitle="Laporkan gejala ayam sakit beserta foto agar pemilik dapat meneruskannya ke dokter hewan."
        backTo="/"
        actions={
          <LinkButton to="/kesehatan/baru" size="lg" icon={<Plus size={22} aria-hidden />}>
            Laporkan kesehatan ayam
          </LinkButton>
        }
      />

      {saved && (
        <Banner tone="success">
          Laporan tersimpan di HP.{' '}
          {sync.online ? 'Sedang dikirim ke pemilik.' : 'Akan dikirim otomatis saat ada sinyal.'}
        </Banner>
      )}

      {observations?.length === 0 && (
        <EmptyState
          icon={<HeartPulse size={28} aria-hidden />}
          title="Belum ada laporan kesehatan"
          description="Jika ada ayam terlihat sakit atau lemas, tekan tombol di atas untuk melapor."
        />
      )}

      {observations && observations.length > 0 && (
        <div className="cards-grid">
          {observations.map((o) => {
            const status = statusOf(o)
            return (
              <Card key={o.id} stack>
                <div className="row--between">
                  <strong>{houseName(o.house_id)}</strong>
                  <Badge tone={status.tone}>{status.text}</Badge>
                </div>
                <span className="muted">{formatDateTime(o.observed_at)}</span>
                <span>{symptomText(o.symptoms, o.other_symptoms)}</span>
                {o.errors && (
                  <span className="field-error">{Object.values(o.errors).join(' ')}</span>
                )}
                {o.vet_advice && (
                  <Banner tone="success">
                    <strong>Saran dokter hewan:</strong> {o.vet_advice}
                  </Banner>
                )}
                {o.sync_status !== 'synced' && (
                  <Button
                    variant="danger"
                    icon={<Trash2 size={18} aria-hidden />}
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => setDeleteId(o.id)}
                  >
                    Hapus laporan
                  </Button>
                )}
              </Card>
            )
          })}
        </div>
      )}

      <ConfirmSheet
        open={deleteId !== null}
        title="Hapus laporan ini?"
        message="Laporan yang belum terkirim ini akan dihapus dari HP Anda."
        confirmLabel="Ya, hapus"
        danger
        onConfirm={() => {
          if (deleteId) removeObservation(db, deleteId)
          setDeleteId(null)
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}
