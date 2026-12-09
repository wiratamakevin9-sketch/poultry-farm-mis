import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDb, type FarmDb } from '../../db/db'
import { WorkerProvider } from '../../sync/WorkerContext'
import BiosecurityPage from './BiosecurityPage'

const USER = {
  id: 'u-bio-1',
  username: 'pekerja1',
  full_name: 'Pekerja 1',
  role: 'WORKER' as const,
  is_active: true,
  farm_id: 'f1',
  farm_name: 'Peternakan Beneng Bahagia',
}

let db: FarmDb | null = null

afterEach(async () => {
  if (db) {
    await db.delete()
    db = null
  }
})

describe('BiosecurityPage', () => {
  it('saves a biosecurity activity offline into IndexedDB', async () => {
    db = getDb(`bio-test-${crypto.randomUUID()}`)
    await db.houses.put({
      id: 'h1',
      name: 'Kandang 1',
      capacity: 1000,
      is_active: true,
      active_flock: null,
    })

    const runSync = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <WorkerProvider user={USER} db={db} run={runSync}>
          <BiosecurityPage />
        </WorkerProvider>
      </MemoryRouter>,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Catat biosekuriti/i }))
    await user.selectOptions(screen.getByLabelText('Jenis kegiatan'), 'DISINFECTION')
    await user.selectOptions(screen.getByLabelText('Lokasi'), 'h1')
    await user.type(screen.getByLabelText(/Bahan \/ produk/i), 'Antisep')
    await user.type(screen.getByLabelText(/Catatan/i), 'Semprot seluruh kandang')
    await user.click(screen.getByRole('button', { name: /Simpan kegiatan/i }))

    await waitFor(async () => {
      const saved = await db!.biosecurity.toArray()
      expect(saved).toHaveLength(1)
      expect(saved[0].activity_type).toBe('DISINFECTION')
      expect(saved[0].house_id).toBe('h1')
      expect(saved[0].product_used).toBe('Antisep')
      expect(saved[0].sync_status).toBe('pending')
    })

    expect(
      await screen.findByText(/Kegiatan biosekuriti tersimpan di HP/i),
    ).toBeVisible()
    expect(screen.getByText('Disinfeksi / semprot kandang')).toBeVisible()
  })
})
