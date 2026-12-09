import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, Clock, Plus, Save, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import PhotoPicker from '../../components/PhotoPicker'
import PhotoThumb from '../../components/PhotoThumb'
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
import { saveBiosecurity } from '../../db/biosecurity'
import { formatDateTime } from '../../lib/format'
import type { CompressedPhoto } from '../../lib/image'
import { BIOSECURITY_LABELS, type BiosecurityType } from '../../lib/labels'
import { useWorker } from '../../sync/WorkerContext'
import TodayPanel from './TodayPanel'

const TYPES = Object.entries(BIOSECURITY_LABELS) as [BiosecurityType, string][]

/** UC13: Worker biosecurity activity recording (offline-first) + today's vaccinations/treatments. */
export default function BiosecurityPage() {
  const { db, sync } = useWorker()
  const houses = useLiveQuery(
    async () => (await db.houses.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [db],
    [],
  )
  const activities = useLiveQuery(
    () => db.biosecurity.orderBy('performed_at').reverse().limit(30).toArray(),
    [db],
    [],
  )

  const [showForm, setShowForm] = useState(false)
  const [activityType, setActivityType] = useState<BiosecurityType>('DISINFECTION')
  const [houseId, setHouseId] = useState('')
  const [productUsed, setProductUsed] = useState('')
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState<{ key: string; photo: CompressedPhoto } | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedBanner, setSavedBanner] = useState(false)

  const houseName = (id: string | null) =>
    id ? (houses.find((h) => h.id === id)?.name ?? 'Kandang') : 'Seluruh peternakan'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setSavedBanner(false)
    try {
      await saveBiosecurity(
        db,
        {
          house_id: houseId || null,
          activity_type: activityType,
          product_used: productUsed.trim(),
          notes: notes.trim(),
        },
        photo?.photo ?? null,
      )
      setProductUsed('')
      setNotes('')
      setPhoto(null)
      setShowForm(false)
      setSavedBanner(true)
      sync.sync()
    } finally {
      setSaving(false)
    }
  }

  const formAside = showForm ? (
    <form onSubmit={submit}>
      <GlassCard stack>
        <span className="eyebrow">CATATAN BARU</span>
        <h2>Catat kegiatan biosekuriti</h2>
        <Select
          id="bio-type"
          label="Jenis kegiatan"
          value={activityType}
          onChange={(e) => setActivityType(e.target.value as BiosecurityType)}
        >
          {TYPES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </Select>

        <Select
          id="bio-house"
          label="Lokasi"
          value={houseId}
          onChange={(e) => setHouseId(e.target.value)}
        >
          <option value="">Seluruh peternakan</option>
          {houses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </Select>

        <label htmlFor="bio-product">
          <span>
            Bahan / produk yang dipakai <span className="muted">– opsional</span>
          </span>
          <input
            id="bio-product"
            value={productUsed}
            maxLength={150}
            onChange={(e) => setProductUsed(e.target.value)}
            placeholder="Contoh: Antisep, Rodalon, kapur"
          />
        </label>

        <label htmlFor="bio-notes">
          <span>
            Catatan <span className="muted">– opsional</span>
          </span>
          <textarea
            id="bio-notes"
            rows={3}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: semprot seluruh dinding dan lantai kandang"
          />
        </label>

        <div className="stack-sm">
          <span style={{ fontWeight: 600 }}>
            Foto bukti <span className="muted">– opsional</span>
          </span>
          {photo ? (
            <PhotoThumb
              photo={{
                ...photo.photo,
                id: photo.key,
                kind: 'BIOSECURITY',
                house_id: houseId || null,
                taken_at: '',
                status: 'pending',
              }}
              caption="Foto biosekuriti"
              unsaved
              onRemove={() => setPhoto(null)}
            />
          ) : (
            <PhotoPicker
              label="Ambil foto bukti"
              onPhoto={(p) => setPhoto({ key: crypto.randomUUID(), photo: p })}
            />
          )}
        </div>

        <div className="row">
          <Button
            type="submit"
            size="lg"
            icon={<Save size={22} aria-hidden />}
            disabled={saving}
          >
            {saving ? 'Menyimpan…' : 'Simpan kegiatan'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setShowForm(false)}
          >
            Batal
          </Button>
        </div>
      </GlassCard>
    </form>
  ) : (
    <GlassCard stack>
      <span className="eyebrow">KEGIATAN BARU</span>
      <h2>Catat kebersihan kandang</h2>
      <p className="muted">
        Disinfeksi, kebersihan kandang, tamu masuk, atau penggantian alas kaki. Bisa dicatat tanpa
        sinyal.
      </p>
      <Button
        size="lg"
        fullWidth
        icon={<Plus size={22} aria-hidden />}
        onClick={() => {
          setSavedBanner(false)
          setShowForm(true)
        }}
      >
        Catat biosekuriti
      </Button>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC13 · KEBERSIHAN & VAKSINASI"
        title="Biosekuriti & Tugas"
        subtitle="Vaksinasi hari ini dan catatan kebersihan, disinfeksi, atau tamu kandang."
        backTo="/"
      />

      {savedBanner && (
        <Banner tone="success">
          Kegiatan biosekuriti tersimpan di HP. Akan dikirim otomatis saat ada sinyal.
        </Banner>
      )}

      <StickyPanel aside={formAside}>
        <TodayPanel />

        <section className="stack-sm" aria-labelledby="recent-bio-heading">
          <h2 id="recent-bio-heading">Kegiatan biosekuriti terbaru</h2>
          {activities.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={28} aria-hidden />}
              title="Belum ada catatan biosekuriti"
              description="Tekan 'Catat biosekuriti' untuk mencatat pembersihan, disinfeksi, atau tamu masuk. Bisa dipakai tanpa sinyal."
            />
          ) : (
            activities.map((a) => (
              <Card key={a.id} stack>
                <div className="row--between">
                  <strong>{BIOSECURITY_LABELS[a.activity_type] ?? a.activity_type}</strong>
                  {a.sync_status === 'synced' ? (
                    <Badge tone="ok" icon={<CheckCircle2 size={14} aria-hidden />}>
                      Terkirim
                    </Badge>
                  ) : a.sync_status === 'rejected' ? (
                    <Badge tone="bad">Ditolak</Badge>
                  ) : (
                    <Badge tone="warn" icon={<Clock size={14} aria-hidden />}>
                      Menunggu sinyal
                    </Badge>
                  )}
                </div>
                <div className="muted">
                  {houseName(a.house_id)} · {formatDateTime(a.performed_at)}
                </div>
                {a.product_used && (
                  <div>
                    <span className="muted">Bahan: </span>
                    {a.product_used}
                  </div>
                )}
                {a.notes && <div className="muted">{a.notes}</div>}
              </Card>
            ))
          )}
        </section>
      </StickyPanel>
    </div>
  )
}
