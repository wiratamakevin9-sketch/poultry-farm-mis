import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  HeartPulse,
  Mic,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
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
import type { LocalVoiceNote } from '../../db/db'
import { farmDate } from '../../lib/farmDate'
import { formatDateTime } from '../../lib/format'
import { SYMPTOMS } from '../../lib/symptoms'
import { useWorker } from '../../sync/WorkerContext'

const MAX_SECONDS = 120

/** UC6: Record voice notes up to 2 min offline; Gemini transcribes & extracts when online; worker confirms before saving. */
export default function VoiceNotePage() {
  const { db, sync } = useWorker()
  const navigate = useNavigate()

  const houses = useLiveQuery(
    async () => (await db.houses.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [db],
    [],
  )
  const notes = useLiveQuery(
    () => db.voiceNotes.orderBy('recorded_at').reverse().limit(20).toArray(),
    [db],
    [],
  )

  const [geminiEnabled, setGeminiEnabled] = useState<boolean | null>(null)
  const [houseId, setHouseId] = useState('')
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [micError, setMicError] = useState<string | null>(null)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const elapsedRef = useRef(0)

  useEffect(() => {
    api<{ gemini_enabled?: boolean }>('/auth/config')
      .then((c) => setGeminiEnabled(Boolean(c.gemini_enabled)))
      .catch(() => setGeminiEnabled(null))
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop())
    }
  }, [])

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    setRecording(false)
  }

  async function startRecording() {
    setMicError(null)
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError(
        'Rekam suara membutuhkan koneksi aman (HTTPS atau localhost) dan izin mikrofon browser.',
      )
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      chunksRef.current = []
      elapsedRef.current = 0
      setElapsed(0)

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (blob.size === 0) return
        const item: LocalVoiceNote = {
          id: crypto.randomUUID(),
          house_id: houseId || null,
          mime_type: blob.type || 'audio/webm',
          duration_seconds: Math.max(1, elapsedRef.current),
          recorded_at: new Date().toISOString(),
          blob,
          status: 'pending',
          transcript: '',
        }
        await db.voiceNotes.add(item)
        sync.sync()
      }

      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1
        setElapsed(elapsedRef.current)
        if (elapsedRef.current >= MAX_SECONDS) {
          stopRecording()
        }
      }, 1000)
    } catch {
      setMicError(
        'Izin mikrofon ditolak atau tidak tersedia. Izinkan mikrofon di pengaturan browser lalu coba lagi.',
      )
    }
  }

  function applyToDailyRecord(note: LocalVoiceNote) {
    const ext = note.extracted
    const targetHouse =
      note.house_id || ext?.house_id || houses.find((h) => h.active_flock)?.id || ''
    if (!targetHouse) return
    navigate(`/catat/${targetHouse}/${farmDate()}`, {
      state: {
        prefill: {
          source: 'VOICE',
          sourceId: note.id,
          eggs_good: ext?.eggs_good ?? null,
          eggs_cracked: ext?.eggs_cracked ?? null,
          eggs_dirty: ext?.eggs_dirty ?? null,
          eggs_rejected: ext?.eggs_rejected ?? null,
          feed_kg: ext?.feed_kg ?? null,
          dead: ext?.dead ?? null,
          culled: ext?.culled ?? null,
          notes: note.transcript,
        },
      },
    })
  }

  function applyToHealthReport(note: LocalVoiceNote) {
    const ext = note.extracted
    navigate('/kesehatan/baru', {
      state: {
        prefill: {
          source: 'VOICE',
          sourceId: note.id,
          house_id: note.house_id || ext?.house_id || '',
          symptoms: ext?.symptoms ?? [],
          notes: note.transcript,
        },
      },
    })
  }

  const recorderAside = (
    <GlassCard stack>
      <span className="eyebrow">REKAM SUARA</span>
      <h2>Perekam baru</h2>
      <Select
        id="voice-house"
        label="Kandang (opsional)"
        value={houseId}
        onChange={(e) => setHouseId(e.target.value)}
      >
        <option value="">Sebutkan di rekaman…</option>
        {houses.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </Select>

      {recording ? (
        <div className="stack-sm">
          <Banner tone="warning">
            Sedang merekam… {elapsed} / {MAX_SECONDS} detik
          </Banner>
          <Button
            variant="danger-solid"
            size="lg"
            fullWidth
            icon={<Square size={22} aria-hidden />}
            onClick={stopRecording}
          >
            Selesai merekam
          </Button>
        </div>
      ) : (
        <Button
          size="lg"
          fullWidth
          icon={<Mic size={22} aria-hidden />}
          onClick={startRecording}
        >
          Mulai rekam suara
        </Button>
      )}
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC6 · CATATAN SUARA"
        title="Catatan suara"
        subtitle="Rekam suara maksimal 2 menit. Hasil salinan dan angka harus diperiksa dulu sebelum disimpan."
        backTo="/"
      />

      {geminiEnabled === false && (
        <Banner tone="warning">
          Fitur salin catatan suara otomatis belum diaktifkan di server (GEMINI_API_KEY belum
          diisi). Rekaman Anda tetap tersimpan aman di antrean HP.
        </Banner>
      )}
      {!sync.online && (
        <Banner tone="info">
          Sedang tanpa sinyal. Anda tetap bisa merekam suara — rekaman akan disalin saat sinyal
          kembali.
        </Banner>
      )}
      {micError && <Banner tone="error">{micError}</Banner>}

      <StickyPanel aside={recorderAside}>
        <section className="stack-sm" aria-labelledby="voice-list-heading">
          <div className="row--between">
            <h2 id="voice-list-heading">Daftar rekaman suara</h2>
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

          {notes.length === 0 ? (
            <EmptyState
              icon={<Mic size={28} aria-hidden />}
              title="Belum ada catatan suara"
              description="Tekan 'Mulai rekam suara' untuk melaporkan jumlah telur, pakan, atau kondisi ayam dengan suara."
            />
          ) : (
            notes.map((note) => (
              <Card key={note.id} stack>
                <div className="row--between">
                  <strong>
                    Rekaman {formatDateTime(note.recorded_at)} ({note.duration_seconds} dtk)
                  </strong>
                  {note.status === 'applied' ? (
                    <Badge tone="ok" icon={<CheckCircle2 size={14} aria-hidden />}>
                      Sudah dipakai
                    </Badge>
                  ) : note.status === 'extracted' ? (
                    <Badge tone="info">Siap diperiksa</Badge>
                  ) : note.status === 'failed' ? (
                    <Badge tone="bad" icon={<AlertTriangle size={14} aria-hidden />}>
                      Gagal
                    </Badge>
                  ) : (
                    <Badge tone="warn" icon={<Clock size={14} aria-hidden />}>
                      Menunggu sinyal
                    </Badge>
                  )}
                </div>

                {note.error && <Banner tone="warning">{note.error}</Banner>}

                {note.transcript && (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--green-50)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="muted" style={{ fontSize: 'var(--font-size-xs)' }}>
                      Transkrip suara:
                    </div>
                    <div>“{note.transcript}”</div>
                  </div>
                )}

                {note.extracted && (
                  <div className="stack-sm">
                    {note.extracted.symptoms?.length > 0 && (
                      <div>
                        <span className="muted">Gejala disebut: </span>
                        {note.extracted.symptoms
                          .map((code) => SYMPTOMS[code] ?? code)
                          .join(', ')}
                      </div>
                    )}
                    <div className="row">
                      <Button
                        size="lg"
                        icon={<ClipboardEdit size={20} aria-hidden />}
                        onClick={() => applyToDailyRecord(note)}
                      >
                        Gunakan ke catatan harian
                      </Button>
                      <Button
                        variant="secondary"
                        size="lg"
                        icon={<HeartPulse size={20} aria-hidden />}
                        onClick={() => applyToHealthReport(note)}
                      >
                        Gunakan ke laporan ayam
                      </Button>
                    </div>
                  </div>
                )}

                {note.status !== 'applied' && (
                  <Button
                    variant="ghost"
                    icon={<Trash2 size={18} aria-hidden />}
                    onClick={() => db.voiceNotes.delete(note.id)}
                  >
                    Hapus rekaman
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
