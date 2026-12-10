import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AssistantPage from './AssistantPage'

afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
})

describe('UC11 AssistantPage', () => {
  it('shows offline banner and disables asking when offline', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    render(
      <MemoryRouter>
        <AssistantPage />
      </MemoryRouter>,
    )
    expect(screen.getByText(/membutuhkan koneksi internet/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /Tanya asisten/i })).toBeDisabled()
  })

  it('submits a question online and renders answer with clickable citations', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/auth/config')) {
        return new Response(JSON.stringify({ registration_enabled: false, gemini_enabled: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/assistant/history')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/assistant/ask')) {
        return new Response(
          JSON.stringify({
            id: 'log-1',
            question: 'Berapa telur Kandang 1?',
            answer: 'Total telur Kandang 1 hari ini 3.920 butir.',
            citations: [
              {
                kind: 'RECORD',
                id: 'rec-1',
                label: 'Kandang 1 (2026-12-10)',
                link: '/pemilik/catatan?house_id=h1',
              },
            ],
            model: 'mock-gemini',
            latency_ms: 42,
            created_at: '2026-12-10T02:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 404 })
    })

    render(
      <MemoryRouter>
        <AssistantPage />
      </MemoryRouter>,
    )

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/Tulis pertanyaan/i), 'Berapa telur Kandang 1?')
    await user.click(screen.getByRole('button', { name: /Tanya asisten/i }))

    await waitFor(() => {
      expect(screen.getByText(/Total telur Kandang 1 hari ini 3\.920 butir/)).toBeVisible()
    })
    expect(screen.getByRole('link', { name: /Kandang 1 \(2026-12-10\)/ })).toBeVisible()
  })

  it('formats Markdown headings, bold, lists and hides raw UUID citation tags', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/auth/config')) {
        return new Response(JSON.stringify({ registration_enabled: false, gemini_enabled: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/assistant/history')) {
        return new Response(
          JSON.stringify([
            {
              id: 'log-md',
              question: 'Apa masalah Kandang 1?',
              answer:
                '1. **Produksi telur anjlok**: Turun 21% [REC:74e276d7-2562-4ece-b916-315ba238fc6b].\n\n**Rekomendasi:**\n- Periksa ventilasi\n\nIni bukan diagnosis. Hubungi dokter hewan.',
              citations: [
                {
                  kind: 'RECORD',
                  id: '74e276d7-2562-4ece-b916-315ba238fc6b',
                  label: 'Kandang 1 (2026-12-10)',
                  link: '/pemilik/catatan?house_id=h1',
                },
              ],
              model: 'mock-gemini',
              latency_ms: 50,
              created_at: '2026-12-10T02:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 404 })
    })

    render(
      <MemoryRouter>
        <AssistantPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Produksi telur anjlok')).toBeVisible()
    })
    expect(screen.getByText('Rekomendasi')).toBeVisible()
    expect(screen.getByText('Periksa ventilasi')).toBeVisible()
    // Raw markdown asterisks and raw UUID tokens must never appear to the user
    expect(screen.queryByText(/\*\*Produksi/)).not.toBeInTheDocument()
    expect(screen.queryByText(/74e276d7-2562-4ece/)).not.toBeInTheDocument()
  })
})
