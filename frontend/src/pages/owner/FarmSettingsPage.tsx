import { MapPin, Save } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { FarmProfile } from '../../api/types'
import { loadSession, saveSession } from '../../auth/storage'
import NumberField from '../../components/NumberField'
import {
  Badge,
  Banner,
  Button,
  Card,
  Field,
  GlassCard,
  PageHeader,
  Skeleton,
  StickyPanel,
} from '../../components/ui'
import { parseDecimal } from '../../lib/validation'

/** UC3: Manage Farm profile and per-farm settings (location for weather, egg weight, tray, feed). */
export default function FarmSettingsPage() {
  const [farm, setFarm] = useState<FarmProfile | null>(null)
  const [form, setForm] = useState({
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    egg_weight_g: '62',
    eggs_per_tray: '30',
    feed_low_days: '7',
  })
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const f = await api<FarmProfile>('/farm')
      setFarm(f)
      setForm({
        name: f.name,
        address: f.address,
        latitude: f.latitude === null ? '' : String(f.latitude),
        longitude: f.longitude === null ? '' : String(f.longitude),
        egg_weight_g: String(f.egg_weight_g),
        eggs_per_tray: String(f.eggs_per_tray),
        feed_low_days: String(f.feed_low_days),
      })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    const lat = form.latitude.trim() === '' ? null : parseDecimal(form.latitude)
    const lon = form.longitude.trim() === '' ? null : parseDecimal(form.longitude)
    if (
      (form.latitude.trim() !== '' && lat === null) ||
      (form.longitude.trim() !== '' && lon === null)
    ) {
      setMessage({
        kind: 'error',
        text: 'Koordinat lokasi harus berupa angka (contoh: -8.536 dan 115.402).',
      })
      return
    }
    setSaving(true)
    try {
      const updated = await api<FarmProfile>('/farm', {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim(),
          latitude: lat,
          longitude: lon,
          egg_weight_g: Number(form.egg_weight_g),
          eggs_per_tray: Number(form.eggs_per_tray),
          feed_low_days: Number(form.feed_low_days),
        }),
      })
      setFarm(updated)
      const session = loadSession()
      if (session) {
        saveSession({ ...session, user: { ...session.user, farm_name: updated.name } })
      }
      setMessage({ kind: 'success', text: 'Profil peternakan berhasil disimpan.' })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const summaryAside = (
    <GlassCard stack>
      <span className="eyebrow">RINGKASAN PROFIL</span>
      <h2>{form.name || 'Peternakan Anda'}</h2>
      <p className="muted">{form.address || 'Alamat belum diisi'}</p>
      <div className="stack-sm">
        <div className="row--between">
          <span className="muted">Lokasi cuaca</span>
          <Badge tone={form.latitude && form.longitude ? 'ok' : 'neutral'}>
            {form.latitude && form.longitude ? 'Terpasang' : 'Belum diatur'}
          </Badge>
        </div>
        <div className="row--between">
          <span className="muted">Berat rata-rata telur</span>
          <strong>{form.egg_weight_g || '62'} g</strong>
        </div>
        <div className="row--between">
          <span className="muted">Isi 1 tray</span>
          <strong>{form.eggs_per_tray || '30'} butir</strong>
        </div>
        <div className="row--between">
          <span className="muted">Batas stok pakan</span>
          <strong>{form.feed_low_days || '7'} hari</strong>
        </div>
      </div>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC3 · PROFIL & PENGATURAN"
        title="Atur peternakan"
        subtitle="Nama, alamat, lokasi cuaca, dan pengaturan hitung telur serta pakan."
        backTo="/pemilik/lainnya"
      />
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}
      {!farm && !message ? (
        <Skeleton lines={5} />
      ) : (
        <StickyPanel aside={summaryAside}>
          <Card>
            <form className="stack" onSubmit={submit}>
              <Field id="farm-name" label="Nama peternakan">
                <input
                  id="farm-name"
                  value={form.name}
                  maxLength={100}
                  required
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>

              <Field id="farm-address" label="Alamat" optional>
                <textarea
                  id="farm-address"
                  rows={2}
                  maxLength={500}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>

              <div className="stack stack--tight">
                <div className="row">
                  <MapPin size={20} aria-hidden />
                  <strong>Lokasi untuk data cuaca otomatis</strong>
                </div>
                <p className="muted">
                  Di Google Maps, klik kanan lokasi kandang lalu salin dua angka koordinatnya
                  (contoh Getakan, Klungkung: -8.536 dan 115.402).
                </p>
                <div className="grid-2">
                  <Field id="farm-lat" label="Lintang (Latitude)" optional>
                    <input
                      id="farm-lat"
                      inputMode="decimal"
                      placeholder="-8.536"
                      value={form.latitude}
                      onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    />
                  </Field>
                  <Field id="farm-lon" label="Bujur (Longitude)" optional>
                    <input
                      id="farm-lon"
                      inputMode="decimal"
                      placeholder="115.402"
                      value={form.longitude}
                      onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    />
                  </Field>
                </div>
              </div>

              <div className="grid-2">
                <NumberField
                  id="farm-egg-weight"
                  label="Rata-rata berat telur"
                  unit="gram"
                  value={form.egg_weight_g}
                  onChange={(v) => setForm({ ...form, egg_weight_g: v })}
                />
                <NumberField
                  id="farm-eggs-tray"
                  label="Isi satu tray"
                  unit="butir"
                  value={form.eggs_per_tray}
                  onChange={(v) => setForm({ ...form, eggs_per_tray: v })}
                />
              </div>

              <NumberField
                id="farm-feed-days"
                label="Peringatan stok pakan menipis"
                unit="hari"
                hint="Tampilkan peringatan jika stok pakan cukup kurang dari jumlah hari ini."
                value={form.feed_low_days}
                onChange={(v) => setForm({ ...form, feed_low_days: v })}
              />

              <Button
                type="submit"
                size="lg"
                fullWidth
                icon={<Save size={22} aria-hidden />}
                disabled={saving}
              >
                {saving ? 'Menyimpan…' : 'Simpan profil peternakan'}
              </Button>
            </form>
          </Card>
        </StickyPanel>
      )}
    </div>
  )
}
