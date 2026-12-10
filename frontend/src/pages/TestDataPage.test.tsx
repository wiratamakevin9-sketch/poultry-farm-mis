import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TestDataPage from './TestDataPage'

afterEach(() => {
  vi.restoreAllMocks()
})

function renderPage(onAfterChange = vi.fn().mockResolvedValue(undefined)) {
  return {
    onAfterChange,
    ...render(
      <MemoryRouter>
        <TestDataPage backTo="/pemilik/lainnya" onAfterChange={onAfterChange} />
      </MemoryRouter>,
    ),
  }
}

describe('TestDataPage', () => {
  it('shows warning confirmation before seeding dummy data and does nothing on cancel', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          action: 'seed_dummy',
          data_epoch: 2,
          summary: {
            records: 112,
            alerts: 1,
            feed_batches: 2,
            weather_days: 14,
            sales: 5,
            vaccinations: 2,
            treatments: 1,
            biosecurity: 3,
            observations: 2,
          },
          message: 'Data dummy berhasil ditambahkan.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const user = userEvent.setup()
    const { onAfterChange } = renderPage()

    // Permanent warning banner is visible immediately.
    expect(screen.getByText(/pemilik dan semua pekerja/i)).toBeInTheDocument()

    // Click "Tambah data dummy" -> confirmation warning appears, API NOT called yet.
    await user.click(screen.getByRole('button', { name: 'Tambah data dummy' }))
    expect(screen.getByText('Peringatan: Tambah data dummy?')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    // Cancel closes the warning without calling the API.
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(fetchMock).not.toHaveBeenCalled()

    // Confirm triggers POST /api/test-data/seed-dummy and runs onAfterChange.
    await user.click(screen.getByRole('button', { name: 'Tambah data dummy' }))
    await user.click(screen.getByRole('button', { name: 'Ya, tambah data dummy' }))

    await waitFor(() => {
      expect(screen.getByText('Data dummy berhasil ditambahkan.')).toBeInTheDocument()
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/test-data/seed-dummy')
    expect(onAfterChange).toHaveBeenCalledWith(2)
  })

  it('shows danger warning confirmation before resetting all data', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          action: 'reset',
          data_epoch: 3,
          deleted: { daily_records: 112, egg_sales: 5 },
          message: 'Semua data operasional peternakan berhasil dihapus.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const user = userEvent.setup()
    const { onAfterChange } = renderPage()

    await user.click(screen.getByRole('button', { name: 'Reset semua data' }))
    expect(screen.getByText('Peringatan: Reset semua data?')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Ya, reset semua data' }))
    await waitFor(() => {
      expect(
        screen.getByText('Semua data operasional peternakan berhasil dihapus.'),
      ).toBeInTheDocument()
    })
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/test-data/reset')
    expect(onAfterChange).toHaveBeenCalledWith(3)
  })
})
