import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RegisterPage from './RegisterPage'

const registerMock = vi.hoisted(() => vi.fn())
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  registerOwner: registerMock,
}))

beforeEach(() => {
  registerMock.mockReset()
})

describe('RegisterPage (UC1)', () => {
  it('validates password length and submits owner + farm registration', async () => {
    const user = userEvent.setup()
    registerMock.mockResolvedValue({
      accessToken: 'a',
      refreshToken: 'r',
      user: { id: 'u1', username: 'made', full_name: 'Pak Made', role: 'OWNER', is_active: true },
    })

    render(
      <MemoryRouter initialEntries={['/daftar']}>
        <Routes>
          <Route path="/daftar" element={<RegisterPage />} />
          <Route path="/pemilik/peternakan" element={<p>Atur peternakan</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nama peternakan'), 'Peternakan Maju')
    await user.type(screen.getByLabelText('Nama pemilik'), 'Pak Made')
    await user.type(screen.getByLabelText('Username'), 'made')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Daftar & Masuk' }))

    await waitFor(() =>
      expect(registerMock).toHaveBeenCalledWith({
        farm_name: 'Peternakan Maju',
        owner_name: 'Pak Made',
        username: 'made',
        password: 'password123',
      }),
    )
    expect(await screen.findByText('Atur peternakan')).toBeInTheDocument()
  })
})
