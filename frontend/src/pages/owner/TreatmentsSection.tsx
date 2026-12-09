import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { House, Treatment } from '../../api/types'
import NumberField from '../../components/NumberField'
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  Select,
  type BadgeTone,
} from '../../components/ui'
import { addDays } from '../../lib/farmDate'
import { formatDate } from '../../lib/format'

const PHASE: Record<Treatment['phase'], { text: string; tone: BadgeTone }> = {
  PLANNED: { text: 'Akan datang', tone: 'info' },
  GIVING: { text: 'Sedang diberikan', tone: 'warn' },
  WITHDRAWAL: { text: 'Masa henti obat', tone: 'bad' },
  FINISHED: { text: 'Selesai', tone: 'ok' },
}

const EMPTY = {
  house_id: '',
  medicine_name: '',
  dose: '',
  start_date: '',
  end_date: '',
  withdrawal_days: '',
  notes: '',
}

/** Treatments and their egg withdrawal periods (ADR 0003). Recorded by the owner. */
export default function TreatmentsSection({ houses }: { houses: House[] }) {
  const [items, setItems] = useState<Treatment[] | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [pendingDelete, setPendingDelete] = useState<Treatment | null>(null)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await api<Treatment[]>('/treatments'))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const days = /^\d+$/.test(form.withdrawal_days) ? Number(form.withdrawal_days) : null
  const preview =
    form.end_date && days !== null ? formatDate(addDays(form.end_date, days + 1)) : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    try {
      await api('/treatments', {
        method: 'POST',
        body: JSON.stringify({ ...form, withdrawal_days: days ?? -1 }),
      })
      setForm(EMPTY)
      setMessage({ kind: 'success', text: 'Pengobatan dicatat.' })
      await load()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return
    const item = pendingDelete
    setPendingDelete(null)
    try {
      await api(`/treatments/${item.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  return (
    <div className="stack">
      <div>
        <span className="eyebrow">MASA HENTI OBAT</span>
        <h2>Pengobatan</h2>
        <p className="muted" style={{ marginTop: 4 }}>
          Telur dari kandang yang sedang diobati dan dalam masa henti obat tidak boleh dijual.
        </p>
      </div>
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <Card stack>
        {items === null ? (
          <p className="muted">Memuat…</p>
        ) : items.length === 0 ? (
          <p className="muted">Tidak ada pengobatan dalam 60 hari terakhir.</p>
        ) : (
          <ul className="item-list">
            {items.map((t) => (
              <li key={t.id} className="stack stack--tight">
                <div className="row--between">
                  <strong>
                    {t.house_name} · {t.medicine_name}
                  </strong>
                  <Badge tone={PHASE[t.phase].tone}>{PHASE[t.phase].text}</Badge>
                </div>
                <span className="muted">
                  {formatDate(t.start_date)} – {formatDate(t.end_date)} · masa henti{' '}
                  {t.withdrawal_days} hari{t.dose && ` · ${t.dose}`}
                </span>
                <span>
                  Telur boleh dijual lagi mulai <strong>{formatDate(t.sellable_from)}</strong>
                </span>
                <Button
                  variant="danger"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => setPendingDelete(t)}
                >
                  Hapus
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <form className="stack" onSubmit={submit}>
          <h2>Catat pengobatan</h2>
          <div className="grid-2">
            <Select
              id="treat-house"
              label="Kandang"
              value={form.house_id}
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
              Nama obat
              <input
                value={form.medicine_name}
                maxLength={100}
                required
                onChange={(e) => setForm({ ...form, medicine_name: e.target.value })}
              />
            </label>
          </div>
          <label>
            <span>
              Dosis / cara pemberian <span className="muted">– opsional</span>
            </span>
            <input
              value={form.dose}
              maxLength={500}
              placeholder="Contoh: 1 g per liter air minum"
              onChange={(e) => setForm({ ...form, dose: e.target.value })}
            />
          </label>
          <div className="grid-2">
            <label>
              Mulai
              <input
                type="date"
                value={form.start_date}
                required
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </label>
            <label>
              Selesai
              <input
                type="date"
                value={form.end_date}
                min={form.start_date}
                required
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </label>
          </div>
          <NumberField
            id="withdrawal"
            label="Masa henti obat"
            unit="hari"
            value={form.withdrawal_days}
            onChange={(value) => setForm({ ...form, withdrawal_days: value })}
          />
          {preview && (
            <p className="muted">
              Telur boleh dijual lagi mulai <strong>{preview}</strong>.
            </p>
          )}
          <Button type="submit" size="lg" fullWidth>
            Simpan pengobatan
          </Button>
        </form>
      </Card>

      <ConfirmSheet
        open={pendingDelete !== null}
        title="Hapus catatan pengobatan?"
        message={
          pendingDelete
            ? `Hapus catatan ${pendingDelete.medicine_name} di ${pendingDelete.house_name}?`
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
