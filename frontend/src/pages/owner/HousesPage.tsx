import { Plus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { House } from '../../api/types'
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmSheet,
  GlassCard,
  PageHeader,
  StickyPanel,
} from '../../components/ui'
import { formatDate, formatNumber } from '../../lib/format'

const EMPTY_FLOCK = { breed: '', placement_date: '', initial_bird_count: '' }

export default function HousesPage() {
  const [houses, setHouses] = useState<House[]>([])
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [newHouse, setNewHouse] = useState({ name: '', capacity: '' })
  const [editing, setEditing] = useState<{ id: string; name: string; capacity: string } | null>(
    null,
  )
  const [flockFor, setFlockFor] = useState<House | null>(null)
  const [flockForm, setFlockForm] = useState(EMPTY_FLOCK)
  const [pendingEndFlock, setPendingEndFlock] = useState<House | null>(null)

  const load = useCallback(async () => {
    try {
      setHouses(await api<House[]>('/houses'))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [])

  useEffect(() => {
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

  async function createHouse(event: FormEvent) {
    event.preventDefault()
    const ok = await run(
      () =>
        api('/houses', {
          method: 'POST',
          body: JSON.stringify({ name: newHouse.name, capacity: Number(newHouse.capacity) }),
        }),
      `${newHouse.name} berhasil ditambahkan.`,
    )
    if (ok) setNewHouse({ name: '', capacity: '' })
  }

  async function saveHouse(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    const ok = await run(
      () =>
        api(`/houses/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: editing.name, capacity: Number(editing.capacity) }),
        }),
      'Kandang berhasil diperbarui.',
    )
    if (ok) setEditing(null)
  }

  function toggleHouse(house: House) {
    run(
      () =>
        api(`/houses/${house.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: !house.is_active }),
        }),
      `${house.name} ${house.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`,
    )
  }

  function confirmEndFlock() {
    if (!pendingEndFlock?.active_flock) return
    const house = pendingEndFlock
    setPendingEndFlock(null)
    run(
      () =>
        api(`/flocks/${house.active_flock!.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: false }),
        }),
      `Flock di ${house.name} sudah diakhiri.`,
    )
  }

  async function createFlock(event: FormEvent) {
    event.preventDefault()
    if (!flockFor) return
    const ok = await run(
      () =>
        api('/flocks', {
          method: 'POST',
          body: JSON.stringify({
            house_id: flockFor.id,
            breed: flockForm.breed,
            placement_date: flockForm.placement_date,
            initial_bird_count: Number(flockForm.initial_bird_count),
          }),
        }),
      `Flock baru di ${flockFor.name} berhasil dibuat.`,
    )
    if (ok) {
      setFlockFor(null)
      setFlockForm(EMPTY_FLOCK)
    }
  }

  const addHouseAside = (
    <GlassCard stack>
      <span className="eyebrow">KANDANG BARU</span>
      <form className="stack" onSubmit={createHouse}>
        <h2>Tambah kandang</h2>
        <label>
          Nama kandang
          <input
            value={newHouse.name}
            onChange={(e) => setNewHouse({ ...newHouse, name: e.target.value })}
            required
          />
        </label>
        <label>
          Kapasitas (ekor)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={newHouse.capacity}
            onChange={(e) => setNewHouse({ ...newHouse, capacity: e.target.value })}
            required
          />
        </label>
        <Button type="submit" size="lg" fullWidth icon={<Plus size={20} aria-hidden />}>
          Tambah kandang
        </Button>
      </form>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC3 · KELOLA KANDANG"
        title="Kandang & Flock"
        subtitle="Atur kapasitas kandang serta mulai atau akhiri flock ayam petelur."
        backTo="/pemilik/lainnya"
      />
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <StickyPanel aside={addHouseAside}>
        <div className="cards-grid">
          {houses.map((house) => (
            <Card stack key={house.id}>
              {editing?.id === house.id ? (
                <form className="stack" onSubmit={saveHouse}>
                  <label>
                    Nama kandang
                    <input
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Kapasitas (ekor)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={editing.capacity}
                      onChange={(e) => setEditing({ ...editing, capacity: e.target.value })}
                      required
                    />
                  </label>
                  <div className="row">
                    <Button type="submit">Simpan</Button>
                    <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                      Batal
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="row--between">
                  <div>
                    <h2>{house.name}</h2>
                    <span className="muted">Kapasitas {formatNumber(house.capacity)} ekor</span>
                  </div>
                  <Badge tone={house.is_active ? 'ok' : 'bad'}>
                    {house.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
              )}

              {house.withdrawal_until && (
                <Banner tone="warning">
                  Masa henti obat: telur kandang ini tidak boleh dijual sampai{' '}
                  {formatDate(house.withdrawal_until)}.
                </Banner>
              )}
              {house.active_flock ? (
                <div className="muted">
                  Flock aktif: <strong>{house.active_flock.breed}</strong>, masuk{' '}
                  {formatDate(house.active_flock.placement_date)}, awal{' '}
                  {formatNumber(house.active_flock.initial_bird_count)} ekor, hidup sekarang{' '}
                  <strong>{formatNumber(house.active_flock.live_birds)} ekor</strong>
                </div>
              ) : (
                <Banner tone="warning">Belum ada flock aktif. Pekerja belum bisa mencatat.</Banner>
              )}

              <div className="row">
                <Button
                  variant="secondary"
                  onClick={() =>
                    setEditing({ id: house.id, name: house.name, capacity: String(house.capacity) })
                  }
                >
                  Ubah kandang
                </Button>
                {house.active_flock ? (
                  <Button variant="secondary" onClick={() => setPendingEndFlock(house)}>
                    Akhiri flock
                  </Button>
                ) : (
                  house.is_active && <Button onClick={() => setFlockFor(house)}>Tambah flock</Button>
                )}
                <Button
                  variant={house.is_active ? 'danger' : 'secondary'}
                  onClick={() => toggleHouse(house)}
                >
                  {house.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </div>

              {flockFor?.id === house.id && (
                <form className="stack" onSubmit={createFlock}>
                  <h3>Flock baru untuk {house.name}</h3>
                  <label>
                    Strain / jenis ayam
                    <input
                      value={flockForm.breed}
                      onChange={(e) => setFlockForm({ ...flockForm, breed: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Tanggal masuk kandang
                    <input
                      type="date"
                      value={flockForm.placement_date}
                      onChange={(e) =>
                        setFlockForm({ ...flockForm, placement_date: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Jumlah ayam awal (ekor)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={flockForm.initial_bird_count}
                      onChange={(e) =>
                        setFlockForm({ ...flockForm, initial_bird_count: e.target.value })
                      }
                      required
                    />
                  </label>
                  <div className="row">
                    <Button type="submit">Simpan flock</Button>
                    <Button type="button" variant="secondary" onClick={() => setFlockFor(null)}>
                      Batal
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          ))}
        </div>
      </StickyPanel>

      <ConfirmSheet
        open={pendingEndFlock !== null}
        title="Akhiri flock aktif?"
        message={
          pendingEndFlock
            ? `Akhiri flock aktif di ${pendingEndFlock.name}? Data lama tetap tersimpan.`
            : ''
        }
        confirmLabel="Ya, akhiri"
        danger
        onConfirm={confirmEndFlock}
        onCancel={() => setPendingEndFlock(null)}
      />
    </div>
  )
}
