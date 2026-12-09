import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDb, type FarmDb } from '../../db/db'
import { WorkerProvider } from '../../sync/WorkerContext'
import NotebookPhotoPage from './NotebookPhotoPage'
import VoiceNotePage from './VoiceNotePage'

const USER = {
  id: 'u-nv-1',
  username: 'pekerja1',
  full_name: 'Pekerja 1',
  role: 'WORKER' as const,
  is_active: true,
  farm_id: 'f1',
  farm_name: 'Peternakan Beneng Bahagia',
}

let db: FarmDb | null = null

afterEach(async () => {
  vi.restoreAllMocks()
  if (db) {
    await db.delete()
    db = null
  }
})

describe('UC5 NotebookPhotoPage & UC6 VoiceNotePage', () => {
  it('shows feature-disabled notice and displays extracted notebook drafts for worker review', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ registration_enabled: false, gemini_enabled: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    db = getDb(`nv-book-${crypto.randomUUID()}`)
    await db.houses.put({
      id: 'h1',
      name: 'Kandang 1',
      capacity: 1000,
      is_active: true,
      active_flock: {
        id: 'fl1',
        house_id: 'h1',
        breed: 'ISA',
        placement_date: '2026-01-01',
        initial_bird_count: 1000,
        is_active: true,
        live_birds: 990,
      },
    })
    await db.notebookUploads.add({
      id: 'draft-1',
      taken_at: '2026-12-10T07:00:00Z',
      status: 'extracted',
      drafts: [
        {
          date: '2026-12-10',
          house_name: 'Kandang 1',
          house_id: 'h1',
          eggs_good: 850,
          eggs_cracked: 5,
          eggs_dirty: null,
          eggs_rejected: 2,
          feed_kg: 110.5,
          dead: 1,
          culled: 0,
          notes: 'Pagi cerah',
          confidence: { eggs_good: 0.9, eggs_cracked: 0.5 },
        },
      ],
    })

    render(
      <MemoryRouter>
        <WorkerProvider user={USER} db={db} run={vi.fn().mockResolvedValue(undefined)}>
          <NotebookPhotoPage />
        </WorkerProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText(/belum diaktifkan/i)).toBeVisible()
    expect(await screen.findByText('850')).toBeVisible()
    expect(screen.getByText('5 (perlu dicek)')).toBeVisible()
    expect(screen.getByText('Tidak terbaca')).toBeVisible()
    expect(screen.getByRole('button', { name: /Periksa & Simpan/i })).toBeEnabled()
    // Nothing written to daily records automatically.
    expect(await db.records.count()).toBe(0)
  })

  it('shows clear message when microphone is unavailable and displays extracted voice transcript', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ registration_enabled: false, gemini_enabled: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    db = getDb(`nv-voice-${crypto.randomUUID()}`)
    await db.voiceNotes.add({
      id: 'voice-1',
      house_id: 'h1',
      mime_type: 'audio/webm',
      duration_seconds: 15,
      recorded_at: '2026-12-10T08:00:00Z',
      status: 'extracted',
      transcript: 'Kandang 1 telur 800 ada ayam lesu',
      extracted: {
        transcript: 'Kandang 1 telur 800 ada ayam lesu',
        house_name: 'Kandang 1',
        house_id: 'h1',
        eggs_good: 800,
        eggs_cracked: null,
        eggs_dirty: null,
        eggs_rejected: null,
        feed_kg: null,
        dead: null,
        culled: null,
        symptoms: ['LETHARGIC'],
        notes: null,
      },
    })

    render(
      <MemoryRouter>
        <WorkerProvider user={USER} db={db} run={vi.fn().mockResolvedValue(undefined)}>
          <VoiceNotePage />
        </WorkerProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Kandang 1 telur 800 ada ayam lesu/)).toBeVisible()
    expect(screen.getByRole('button', { name: /Gunakan ke catatan harian/i })).toBeVisible()
    expect(screen.getByRole('button', { name: /Gunakan ke laporan ayam/i })).toBeVisible()

    // Click record in jsdom (no MediaRecorder / mic) -> clear message shown.
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Mulai rekam suara/i }))
    await waitFor(() => {
      expect(screen.getByText(/HTTPS atau localhost|izin mikrofon/i)).toBeVisible()
    })
    expect(await db.records.count()).toBe(0)
    expect(await db.observations.count()).toBe(0)
  })
})
