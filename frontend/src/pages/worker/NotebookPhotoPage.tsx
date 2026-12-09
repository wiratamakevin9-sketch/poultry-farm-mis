import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, BookOpen, CheckCircle2, Clock, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import PhotoPicker from '../../components/PhotoPicker'
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  GlassCard,
  PageHeader,
  Select,
  StickyPanel,
} from '../../components/ui'
import type { LocalNotebookUpload, NotebookDraftRecord } from '../../db/db'
import { farmDate } from '../../lib/farmDate'
import { formatDateTime } from '../../lib/format'
import type { CompressedPhoto } from '../../lib/image'
import { useWorker } from '../../sync/WorkerContext'

function FieldChip({
  label,
  value,
  confidence,
}: {
  label: string
  value: string | number | null | undefined
  confidence?: number | null
}) {
  const missing = value === null || value === undefined || value === ''
  const lowConf = confidence != null && confidence < 0.7
  return (
    <div
      className="row--between"
      style={{
        padding: '10px 14px',
        borderRadius: 'var(--radius-sm)',
        background: missing || lowConf ? 'var(--warn-50)' : 'var(--green-50)',
        border: `1px solid ${missing || lowConf ? 'var(--warn-200)' : 'var(--border-subtle)'}`,
      }}
    >
      <span>{label}</span>
      <strong>
        {missing ? 'Tidak terbaca' : String(value)}
        {!missing && lowConf ? ' (perlu dicek)' : ''}
      </strong>
    </div>
  )
}

/** UC5: Capture a handwritten notebook page offline; Gemini extracts drafts when online; worker always confirms before saving. */
export default function NotebookPhotoPage() {
  const { db, sync } = useWorker()
  const navigate = useNavigate()
  const [geminiEnabled, setGeminiEnabled] = useState<boolean | null>(null)
  const [selectedHouse, setSelectedHouse] = useState<Record<string, string>>({})

  const houses = useLiveQuery(
    async () => (await db.houses.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [db],
    [],
  )
  const uploads = useLiveQuery(
    () => db.notebookUploads.orderBy('taken_at').reverse().limit(20).toArray(),
    [db],
    [],
  )

  useEffect(() => {
    api<{ gemini_enabled?: boolean }>('/auth/config')
      .then((c) => setGeminiEnabled(Boolean(c.gemini_enabled)))
      .catch(() => setGeminiEnabled(null))
  }, [])

  async function queuePhoto(photo: CompressedPhoto) {
    const item: LocalNotebookUpload = {
      id: crypto.randomUUID(),
      taken_at: new Date().toISOString(),
      blob: photo.blob,
      thumb: photo.thumb,
      status: 'pending',
      drafts: [],
    }
    await db.notebookUploads.add(item)
    sync.sync()
  }

  function openDraftForConfirmation(uploadId: string, idx: number, draft: NotebookDraftRecord) {
    const key = `${uploadId}-${idx}`
    const targetHouseId =
      selectedHouse[key] || draft.house_id || houses.find((h) => h.active_flock)?.id || ''
    if (!targetHouseId) return
    const targetDate =
      draft.date && /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : farmDate()
    navigate(`/catat/${targetHouseId}/${targetDate}`, {
      state: {
        prefill: {
          source: 'NOTEBOOK',
          sourceId: uploadId,
          eggs_good: draft.eggs_good,
          eggs_cracked: draft.eggs_cracked,
          eggs_dirty: draft.eggs_dirty,
          eggs_rejected: draft.eggs_rejected,
          feed_kg: draft.feed_kg,
          dead: draft.dead,
          culled: draft.culled,
          notes: draft.notes ?? '',
        },
      },
    })
  }

  const captureAside = (
    <GlassCard stack>
      <span className="eyebrow">AMBIL FOTO</span>
      <h2>Ambil foto halaman buku</h2>
      <PhotoPicker label="Foto buku catatan" onPhoto={queuePhoto} />
      <p className="muted">
        Tidak ada angka yang disimpan otomatis ke catatan harian sebelum Anda menekan tombol Simpan.
      </p>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC5 · DIGITALISASI CATATAN"
        title="Foto buku catatan"
        subtitle="Ambil foto halaman buku catatan. Angka yang terbaca wajib diperiksa dulu sebelum disimpan."
        backTo="/"
      />

      {geminiEnabled === false && (
        <Banner tone="warning">
          Fitur baca foto buku otomatis belum diaktifkan di server (GEMINI_API_KEY belum diisi).
          Foto yang diambil tetap disimpan di antrean HP dan tidak hilang.
        </Banner>
      )}
      {!sync.online && (
        <Banner tone="info">
          Sedang tanpa sinyal. Anda tetap bisa memfoto buku catatan — foto akan dibaca otomatis saat
          sinyal kembali.
        </Banner>
      )}

      <StickyPanel aside={captureAside}>
        <section className="stack-sm" aria-labelledby="notebook-queue-heading">
          <div className="row--between">
            <h2 id="notebook-queue-heading">Antrean &amp; hasil baca</h2>
            {sync.online && (
              <Button
                variant="secondary"
                icon={<RefreshCw size={18} aria-hidden />}
                onClick={() => sync.sync()}
                disabled={sync.syncing}
              >
                Cek hasil
              </Button>
            )}
          </div>

          {uploads.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={28} aria-hidden />}
              title="Belum ada foto buku catatan"
              description="Ambil foto buku catatan di panel sebelah. Bisa dipakai saat tidak ada sinyal."
            />
          ) : (
            uploads.map((item) => (
              <Card key={item.id} stack>
                <div className="row--between">
                  <strong>Foto {formatDateTime(item.taken_at)}</strong>
                  {item.status === 'confirmed' ? (
                    <Badge tone="ok" icon={<CheckCircle2 size={14} aria-hidden />}>
                      Sudah disimpan
                    </Badge>
                  ) : item.status === 'extracted' ? (
                    <Badge tone="info">Perlu diperiksa</Badge>
                  ) : item.status === 'failed' ? (
                    <Badge tone="bad" icon={<AlertTriangle size={14} aria-hidden />}>
                      Gagal
                    </Badge>
                  ) : (
                    <Badge tone="warn" icon={<Clock size={14} aria-hidden />}>
                      Menunggu dibaca
                    </Badge>
                  )}
                </div>

                {item.error && <Banner tone="warning">{item.error}</Banner>}

                {item.status === 'extracted' && item.drafts.length === 0 && (
                  <Banner tone="warning">
                    Tidak ada angka yang terbaca dari foto ini. Coba foto ulang di tempat lebih
                    terang.
                  </Banner>
                )}

                {item.drafts.map((draft, idx) => {
                  const key = `${item.id}-${idx}`
                  const chosenHouse =
                    selectedHouse[key] ??
                    draft.house_id ??
                    houses.find((h) => h.active_flock)?.id ??
                    ''
                  const conf = draft.confidence ?? {}
                  return (
                    <div
                      key={key}
                      className="stack-sm"
                      style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}
                    >
                      <div className="row--between">
                        <strong>Draf #{idx + 1}</strong>
                        <span className="muted">{draft.date ?? 'Tanggal hari ini'}</span>
                      </div>
                      <Select
                        id={`draft-house-${key}`}
                        label="Kandang tujuan"
                        value={chosenHouse}
                        onChange={(e) =>
                          setSelectedHouse((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                      >
                        <option value="">Pilih kandang…</option>
                        {houses
                          .filter((h) => h.active_flock)
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name}
                            </option>
                          ))}
                      </Select>
                      <div className="grid-2">
                        <FieldChip
                          label="Telur bagus"
                          value={draft.eggs_good}
                          confidence={conf.eggs_good}
                        />
                        <FieldChip
                          label="Telur retak"
                          value={draft.eggs_cracked}
                          confidence={conf.eggs_cracked}
                        />
                        <FieldChip
                          label="Telur kotor"
                          value={draft.eggs_dirty}
                          confidence={conf.eggs_dirty}
                        />
                        <FieldChip
                          label="Telur afkir"
                          value={draft.eggs_rejected}
                          confidence={conf.eggs_rejected}
                        />
                        <FieldChip
                          label="Pakan (kg)"
                          value={draft.feed_kg}
                          confidence={conf.feed_kg}
                        />
                        <FieldChip label="Ayam mati" value={draft.dead} confidence={conf.dead} />
                        <FieldChip
                          label="Ayam afkir"
                          value={draft.culled}
                          confidence={conf.culled}
                        />
                      </div>
                      {draft.notes && <div className="muted">Catatan: {draft.notes}</div>}
                      <Button
                        size="lg"
                        fullWidth
                        disabled={!chosenHouse}
                        onClick={() => openDraftForConfirmation(item.id, idx, draft)}
                      >
                        Periksa &amp; Simpan ke Catatan Harian
                      </Button>
                    </div>
                  )
                })}

                {item.status !== 'confirmed' && (
                  <Button
                    variant="ghost"
                    icon={<Trash2 size={18} aria-hidden />}
                    onClick={() => db.notebookUploads.delete(item.id)}
                  >
                    Hapus dari antrean
                  </Button>
                )}
              </Card>
            ))
          )}
        </section>
      </StickyPanel>
    </div>
  )
}
