import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { House, Vaccination } from '../../api/types'
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  GlassCard,
  PageHeader,
  Select,
  Skeleton,
  StickyPanel,
  type BadgeTone,
} from '../../components/ui'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate, formatDateTime } from '../../lib/format'
import { VACCINE_METHODS, type VaccineMethod } from '../../lib/labels'
import TreatmentsSection from './TreatmentsSection'

const STATUS: Record<Vaccination['status'], { text: string; tone: BadgeTone }> = {
  OVERDUE: { text: 'Terlewat', tone: 'bad' },
  SCHEDULED: { text: 'Dijadwalkan', tone: 'info' },
  DONE: { text: 'Sudah dilakukan', tone: 'ok' },
}

const EMPTY = {
  house_id: '',
  scheduled_date: '',
  vaccine_name: '',
  method: 'DRINKING_WATER' as VaccineMethod,
  notes: '',
}

export default function SchedulePage() {
  const today = farmDate()
  const [houses, setHouses] = useState<House[]>([])
  const [items, setItems] = useState<Vaccination[] | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Vaccination | null>(null)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      date_from: addDays(today, -7),
      date_to: addDays(today, 30),
    })
    try {
      setItems(await api<Vaccination[]>(`/vaccinations?${params}`))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [today])

  useEffect(() => {
    api<House[]>('/houses').then((list) => setHouses(list.filter((h) => h.is_active)), () => {})
    load()
  }, [load])

  async function run(action: () => Promise<unknown>, success: string) {
    setMessage(null)
    try {
      await action()
      setMessage({ kind: 'success', text: success })
      await load()
      return true
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
      return false
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const body = JSON.stringify(editingId ? { ...form, house_id: undefined } : form)
    const ok = await run(
      () =>
        editingId
          ? api(`/vaccinations/${editingId}`, { method: 'PATCH', body })
          : api('/vaccinations', { method: 'POST', body }),
      editingId ? 'Jadwal vaksinasi diperbarui.' : 'Jadwal vaksinasi ditambahkan.',
    )
    if (ok) {
      setForm(EMPTY)
      setEditingId(null)
    }
  }

  function edit(item: Vaccination) {
    setEditingId(item.id)
    setForm({
      house_id: item.house_id,
      scheduled_date: item.scheduled_date,
      vaccine_name: item.vaccine_name,
      method: item.method,
      notes: item.notes,
    })
  }

  const sorted = [...(items ?? [])].sort(
    (a, b) =>
      Number(b.status === 'OVERDUE') - Number(a.status === 'OVERDUE') ||
      a.scheduled_date.localeCompare(b.scheduled_date),
  )

  const addVaccinationForm = (
    <GlassCard>
      <form className="stack" onSubmit={submit}>
        <span className="eyebrow">FORMULIR VAKSINASI</span>
        <h2>{editingId ? 'Ubah jadwal vaksinasi' : 'Tambah jadwal vaksinasi'}</h2>
        <Select
          id="vacc-house"
          label="Kandang"
          value={form.house_id}
          disabled={!!editingId}
          required
          onChange={(e) => setForm({ ...form, house_id: e.target.value })}
        >
          <option value="">Pilih kandang…</option>
          {houses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </Select>
        <label>
          Tanggal
          <input
            type="date"
            value={form.scheduled_date}
            required
            onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
          />
        </label>
        <label>
          Nama vaksin
          <input
            value={form.vaccine_name}
            maxLength={100}
            required
            placeholder="Contoh: ND-IB"
            onChange={(e) => setForm({ ...form, vaccine_name: e.target.value })}
          />
        </label>
        <Select
          id="vacc-method"
          label="Cara pemberian"
          value={form.method}
          onChange={(e) => setForm({ ...form, method: e.target.value as VaccineMethod })}
        >
          {Object.entries(VACCINE_METHODS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <label>
          <span>
            Catatan <span className="muted">– opsional</span>
          </span>
          <input
            value={form.notes}
            maxLength={500}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </label>
        <div className="row">
          <Button type="submit" size="lg" fullWidth={!editingId}>
            {editingId ? 'Simpan perubahan' : 'Tambah jadwal'}
          </Button>
          {editingId && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditingId(null)
                setForm(EMPTY)
              }}
            >
              Batal
            </Button>
          )}
        </div>
      </form>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="AGENDA KANDANG"
        title="Jadwal vaksinasi & pengobatan"
        subtitle="Pekerja melihat vaksinasi di HP pada harinya dan menekan Konfirmasi setelah selesai."
        backTo="/pemilik/lainnya"
      />
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <StickyPanel aside={addVaccinationForm}>
        <Card stack>
          <h2>7 hari terakhir dan 30 hari ke depan</h2>
          {items === null ? (
            <Skeleton lines={3} />
          ) : sorted.length === 0 ? (
            <p className="muted">Belum ada jadwal.</p>
          ) : (
            <ul className="item-list">
              {sorted.map((item) => (
                <li key={item.id} className="stack stack--tight">
                  <div className="row row--between">
                    <strong>
                      {formatDate(item.scheduled_date)} · {item.house_name}
                    </strong>
                    <Badge tone={STATUS[item.status].tone}>
                      {item.scheduled_date === today && item.status === 'SCHEDULED'
                        ? 'Hari ini'
                        : STATUS[item.status].text}
                    </Badge>
                  </div>
                  <span>
                    {item.vaccine_name} · {VACCINE_METHODS[item.method]}
                    {item.notes && <span className="muted"> · {item.notes}</span>}
                  </span>
                  {item.status === 'DONE' && item.done_at && (
                    <span className="muted">
                      Dikonfirmasi {item.done_by_name} {formatDateTime(item.done_at)}
                      {item.done_note && ` · ${item.done_note}`}
                    </span>
                  )}
                  {item.status !== 'DONE' && (
                    <div className="row">
                      <Button variant="secondary" onClick={() => edit(item)}>
                        Ubah
                      </Button>
                      <Button variant="danger" onClick={() => setPendingDelete(item)}>
                        Hapus
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <TreatmentsSection houses={houses} />
      </StickyPanel>

      <ConfirmSheet
        open={pendingDelete !== null}
        title="Hapus jadwal vaksinasi?"
        message={
          pendingDelete
            ? `Hapus jadwal ${pendingDelete.vaccine_name} di ${pendingDelete.house_name}?`
            : ''
        }
        confirmLabel="Ya, hapus"
        danger
        onConfirm={() => {
          if (pendingDelete) {
            run(
              () => api(`/vaccinations/${pendingDelete.id}`, { method: 'DELETE' }),
              'Jadwal dihapus.',
            )
          }
          setPendingDelete(null)
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
