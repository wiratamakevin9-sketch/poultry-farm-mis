import { UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import { ROLE_LABELS, type User } from '../../api/types'
import type { Role } from '../../auth/storage'
import { useSession } from '../../auth/useSession'
import {
  Badge,
  Banner,
  Button,
  Card,
  DataTable,
  GlassCard,
  PageHeader,
  Select,
  StickyPanel,
} from '../../components/ui'

const EMPTY = { username: '', full_name: '', password: '', role: 'WORKER' as Role }

export default function UsersPage() {
  const me = useSession()?.user
  const [users, setUsers] = useState<User[]>([])
  const [form, setForm] = useState(EMPTY)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [resetFor, setResetFor] = useState<User | null>(null)
  const [newPassword, setNewPassword] = useState('')

  const load = useCallback(async () => {
    try {
      setUsers(await api<User[]>('/users'))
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

  async function createUser(event: FormEvent) {
    event.preventDefault()
    const ok = await run(
      () => api('/users', { method: 'POST', body: JSON.stringify(form) }),
      `Pengguna ${form.username} berhasil dibuat.`,
    )
    if (ok) setForm(EMPTY)
  }

  function toggleActive(user: User) {
    const text = user.is_active ? 'dinonaktifkan' : 'diaktifkan'
    run(
      () =>
        api(`/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: !user.is_active }),
        }),
      `Pengguna ${user.username} ${text}.`,
    )
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault()
    if (!resetFor) return
    const ok = await run(
      () =>
        api(`/users/${resetFor.id}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ new_password: newPassword }),
        }),
      `Password ${resetFor.username} sudah diganti.`,
    )
    if (ok) {
      setResetFor(null)
      setNewPassword('')
    }
  }

  const addUserAside = (
    <GlassCard stack>
      <span className="eyebrow">AKUN BARU</span>
      <form className="stack" onSubmit={createUser}>
        <h2>Tambah pengguna</h2>
        <label>
          Nama lengkap
          <input
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            required
          />
        </label>
        <label>
          Username (huruf, angka, titik atau garis bawah)
          <input
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            pattern="[a-zA-Z0-9._]{3,50}"
            autoCapitalize="none"
            required
          />
        </label>
        <label>
          Password (minimal 6 karakter)
          <input
            type="password"
            minLength={6}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            autoComplete="new-password"
            required
          />
        </label>
        <Select
          id="user-role"
          label="Peran"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
        >
          <option value="WORKER">Pekerja</option>
          <option value="OWNER">Pemilik</option>
        </Select>
        <Button type="submit" size="lg" fullWidth icon={<UserPlus size={20} aria-hidden />}>
          Tambah pengguna
        </Button>
      </form>
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC3 · KELOLA TIM"
        title="Pengguna"
        subtitle="Kelola akun pekerja dan pemilik, ganti kata sandi, atau nonaktifkan akun."
        backTo="/pemilik/lainnya"
      />
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <StickyPanel aside={addUserAside}>
        {resetFor && (
          <GlassCard stack>
            <form className="stack" onSubmit={resetPassword}>
              <h2>Ganti password: {resetFor.full_name}</h2>
              <label>
                Password baru (minimal 6 karakter)
                <input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </label>
              <div className="row">
                <Button type="submit">Simpan password</Button>
                <Button type="button" variant="secondary" onClick={() => setResetFor(null)}>
                  Batal
                </Button>
              </div>
            </form>
          </GlassCard>
        )}

        <Card stack>
          <h2>Daftar pengguna ({users.length})</h2>
          {users.length === 0 ? (
            <p className="muted">Belum ada pengguna.</p>
          ) : (
            <DataTable
              rows={users}
              rowKey={(u) => u.id}
              renderMobileCard={(u) => (
                <Card stack>
                  <div className="row--between">
                    <div>
                      <strong>{u.full_name}</strong>
                      <div className="muted">
                        {u.username} · {ROLE_LABELS[u.role]}
                      </div>
                    </div>
                    <Badge tone={u.is_active ? 'ok' : 'bad'}>
                      {u.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>
                  <div className="row">
                    <Button variant="secondary" onClick={() => setResetFor(u)}>
                      Ganti password
                    </Button>
                    {u.id !== me?.id && (
                      <Button
                        variant={u.is_active ? 'danger' : 'secondary'}
                        onClick={() => toggleActive(u)}
                      >
                        {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                    )}
                  </div>
                </Card>
              )}
              columns={[
                {
                  key: 'name',
                  header: 'Nama',
                  render: (u) => (
                    <div>
                      <strong>{u.full_name}</strong>
                      <div className="muted" style={{ fontSize: 'var(--font-size-xs)' }}>
                        {u.username}
                      </div>
                    </div>
                  ),
                },
                { key: 'role', header: 'Peran', render: (u) => ROLE_LABELS[u.role] },
                {
                  key: 'status',
                  header: 'Status',
                  render: (u) => (
                    <Badge tone={u.is_active ? 'ok' : 'bad'}>
                      {u.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Tindakan',
                  render: (u) => (
                    <div className="row">
                      <Button variant="secondary" onClick={() => setResetFor(u)}>
                        Ganti password
                      </Button>
                      {u.id !== me?.id && (
                        <Button
                          variant={u.is_active ? 'danger' : 'secondary'}
                          onClick={() => toggleActive(u)}
                        >
                          {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card>
      </StickyPanel>
    </div>
  )
}
