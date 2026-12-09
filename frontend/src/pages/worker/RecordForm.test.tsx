import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { House } from '../../api/types'
import { getDb, setMeta, type FarmDb } from '../../db/db'
import { farmDate } from '../../lib/farmDate'
import { WorkerProvider } from '../../sync/WorkerContext'
import RecordForm from './RecordForm'

// The camera photo is shrunk with a canvas, which jsdom does not have.
vi.mock('../../lib/image', () => ({
  compressPhoto: vi.fn(async () => ({
    blob: 'full-image' as unknown as Blob,
    thumb: 'thumbnail' as unknown as Blob,
    width: 1280,
    height: 960,
  })),
}))
URL.createObjectURL = vi.fn(() => 'blob:thumb')
URL.revokeObjectURL = vi.fn()

const USER = { id: 'u1', username: 'pekerja1', full_name: 'Pekerja Satu', role: 'WORKER' as const, is_active: true }
const HOUSE: House = {
  id: 'h1',
  name: 'Kandang 1',
  capacity: 5000,
  is_active: true,
  active_flock: {
    id: 'f1', house_id: 'h1', breed: 'Isa Brown', placement_date: '2026-03-01',
    initial_bird_count: 5000, is_active: true, live_birds: 5000,
  },
}

let db: FarmDb
let n = 0
const run = vi.fn().mockResolvedValue(undefined)

function renderForm(date = farmDate()) {
  return render(
    <WorkerProvider user={USER} db={db} run={run}>
      <MemoryRouter initialEntries={[`/catat/h1/${date}`]}>
        <Routes>
          <Route path="/catat/:houseId/:date" element={<RecordForm />} />
          <Route path="/" element={<p>Beranda</p>} />
        </Routes>
      </MemoryRouter>
    </WorkerProvider>,
  )
}

async function fillVisible(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    const input = screen.getByRole('textbox', { name: new RegExp(`^${label}`) })
    await user.clear(input)
    await user.type(input, value)
  }
}

async function fillAllSteps(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  const step0Keys = ['Tray penuh', 'Sisa butir', 'Telur bagus', 'Telur retak', 'Telur kotor', 'Telur afkir']
  const step1Keys = ['Pakan', 'Air minum']
  const step2Keys = ['Ayam mati', 'Ayam afkir']

  for (const k of step0Keys) {
    if (k in values) await fillVisible(user, { [k]: values[k] })
  }
  await user.click(screen.getByRole('button', { name: 'Lanjut ke Pakan' }))
  for (const k of step1Keys) {
    if (k in values) await fillVisible(user, { [k]: values[k] })
  }
  await user.click(screen.getByRole('button', { name: 'Lanjut ke Ayam' }))
  for (const k of step2Keys) {
    if (k in values) await fillVisible(user, { [k]: values[k] })
  }
}

const VALID = {
  'Telur bagus': '4000',
  'Telur retak': '10',
  'Telur afkir': '5',
  'Telur kotor': '0',
  Pakan: '550',
  'Ayam mati': '2',
  'Ayam afkir': '0',
}

beforeEach(async () => {
  db = getDb(`form-${++n}`)
  await db.houses.put(HOUSE)
  run.mockClear()
})

describe('RecordForm', () => {
  it('shows HDP and feed per bird while typing', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText('Kandang 1')
    await fillVisible(user, { 'Telur bagus': '3990', 'Telur retak': '6', 'Telur afkir': '4' })
    expect(screen.getByTestId('preview-hdp')).toHaveTextContent('80,0%')
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Pakan' }))
    await fillVisible(user, { Pakan: '550,5' })
    expect(screen.getByTestId('preview-feed')).toHaveTextContent('110,1 g')
  })

  it('shows Indonesian errors and does not save invalid data', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText('Kandang 1')
    await fillAllSteps(user, { ...VALID, 'Telur bagus': '6000', Pakan: '0' })
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    // Jumps back to step 1 where egg error lives
    expect(
      await screen.findByText('Total telur (6.015) tidak boleh lebih dari jumlah ayam hidup (5.000).'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Pakan' }))
    expect(screen.getByText('Pakan harus lebih dari 0 kg.')).toBeInTheDocument()
    expect(await db.records.count()).toBe(0)
  })

  it('saves to the phone, queues it, shows success screen and starts a sync', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText('Kandang 1')
    await fillAllSteps(user, VALID)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Tersimpan di HP. Akan dikirim saat ada sinyal.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kembali ke Beranda' }))
    expect(await screen.findByText('Beranda')).toBeInTheDocument()
    const [record] = await db.records.toArray()
    expect(record).toMatchObject({ house_id: 'h1', eggs_good: 4000, feed_kg: 550, sync_status: 'pending' })
    expect(await db.outbox.count()).toBe(1)
    await waitFor(() => expect(run).toHaveBeenCalled())
  })

  it('opens the existing record for the day instead of creating a second one', async () => {
    const user = userEvent.setup()
    const date = farmDate()
    await db.records.put({
      id: 'r1', house_id: 'h1', flock_id: 'f1', record_date: date, eggs_good: 3800,
      eggs_cracked: 1, eggs_rejected: 1, eggs_dirty: 0, feed_kg: 500, water_liters: null, dead: 0,
      culled: 0, notes: '', base_version: 1, updated_at: new Date().toISOString(),
      sync_status: 'synced',
    })
    renderForm(date)
    expect(await screen.findByText(/Ubah data/)).toBeInTheDocument()
    expect(await screen.findByDisplayValue('3800')).toHaveAttribute('id', 'eggs_good')
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Pakan' }))
    expect(screen.getByRole('textbox', { name: /^Pakan/ })).toHaveValue('500')
  })

  it('refuses dates older than yesterday', async () => {
    const user = userEvent.setup()
    renderForm('2020-01-01')
    expect(
      await screen.findByText('Catatan hanya bisa diisi atau diubah untuk hari ini atau kemarin.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /3\. Ayam/ }))
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled()
  })

  it('counts good eggs from full trays and the remainder', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText('Kandang 1')
    await fillVisible(user, { 'Tray penuh': '133', 'Sisa butir': '17' })
    expect(screen.getByRole('textbox', { name: /^Telur bagus/ })).toHaveValue('4007')
    await fillVisible(user, { 'Sisa butir': '30' })
    expect(screen.getByText('Sisa harus kurang dari 30 butir.')).toBeInTheDocument()
  })

  it('saves tray photos with the counts as labels', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText('Kandang 1')
    await fillVisible(user, { 'Tray penuh': '133', 'Sisa butir': '10', 'Telur retak': '25', 'Telur kotor': '12', 'Telur afkir': '5' })
    const photo = new File(['jpeg'], 'tray.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('Foto sisa tray telur bagus'), photo)
    await user.upload(screen.getByLabelText('Foto tray telur retak'), photo)
    await user.upload(screen.getByLabelText('Foto tray telur kotor'), photo)
    expect(await screen.findAllByText('Belum disimpan')).toHaveLength(3)
    expect(await db.photos.count()).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Lanjut ke Pakan' }))
    await fillVisible(user, { Pakan: '550' })
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Ayam' }))
    await fillVisible(user, { 'Ayam mati': '2', 'Ayam afkir': '0' })

    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Tersimpan di HP. Akan dikirim saat ada sinyal.')).toBeInTheDocument()

    const photos = await db.photos.toArray()
    const labels = Object.fromEntries(photos.map((p) => [p.tray_category, p.label_count]))
    expect(labels).toEqual({ GOOD_REMAINDER: 10, CRACKED: 25, DIRTY: 12 })
    expect(photos.every((p) => p.status === 'pending' && p.record_date === farmDate())).toBe(true)
    const [record] = await db.records.toArray()
    expect(record.eggs_good).toBe(4000)
  })

  it('defaults to the oldest feed batch offline (FIFO) and displays day weather', async () => {
    const user = userEvent.setup()
    await setMeta(db, 'feed_batches', [
      {
        id: 'b-old', feed_type: 'Layer A', supplier: 'S1', batch_code: 'LOT-1',
        received_date: '2026-12-01', quantity_kg: '1000', used_kg: '200', remaining_kg: '800',
        price_total: null, expiry_date: null, notes: '',
      },
      {
        id: 'b-new', feed_type: 'Layer B', supplier: 'S2', batch_code: 'LOT-2',
        received_date: '2026-12-08', quantity_kg: '1000', used_kg: '0', remaining_kg: '1000',
        price_total: null, expiry_date: null, notes: '',
      },
    ])
    await setMeta(db, 'weather', [
      { weather_date: farmDate(), temp_max_c: 32, temp_min_c: 24, humidity_pct: 75, rain_mm: 2.5 },
    ])
    renderForm()
    await screen.findByText('Kandang 1')
    expect(screen.getByText(/24–32°C/)).toBeInTheDocument()
    await fillAllSteps(user, VALID)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Tersimpan di HP. Akan dikirim saat ada sinyal.')).toBeInTheDocument()
    const [record] = await db.records.toArray()
    expect(record.feed_batch_id).toBe('b-old')
  })
})
