import { ArrowLeft, Eye, EyeOff, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, NetworkError, registerOwner } from '../api/client'
import { Banner, Button, Card, Field } from '../components/ui'

/** UC1: owner self-registration creates a farm and OWNER account, then opens Atur peternakan. */
export default function RegisterPage() {
  const navigate = useNavigate()
  const [ownerName, setOwnerName] = useState('')
  const [farmName, setFarmName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password minimal 8 karakter.')
      return
    }
    setBusy(true)
    try {
      await registerOwner({
        owner_name: ownerName.trim(),
        farm_name: farmName.trim(),
        username: username.trim(),
        password,
      })
      navigate('/pemilik/peternakan', { replace: true })
    } catch (err) {
      if (err instanceof NetworkError) {
        setError('Pendaftaran membutuhkan internet. Coba lagi saat ada sinyal.')
      } else if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Terjadi kesalahan. Coba lagi.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page" style={{ maxWidth: 480, paddingTop: 32 }}>
      <div className="stack">
        <Link className="tap-link" to="/masuk">
          <ArrowLeft size={22} aria-hidden />
          <span>Kembali ke halaman masuk</span>
        </Link>
        <div>
          <h1 style={{ marginBottom: 4 }}>Daftar peternakan baru</h1>
          <p className="muted" style={{ margin: 0 }}>
            Untuk pemilik peternakan. Akun pekerja dibuat nanti oleh pemilik di menu Pengguna.
          </p>
        </div>

        <Card>
          <form className="stack" onSubmit={submit}>
            <Field id="reg-farm" label="Nama peternakan">
              <input
                id="reg-farm"
                value={farmName}
                maxLength={100}
                placeholder="Contoh: Peternakan Beneng Bahagia"
                onChange={(e) => setFarmName(e.target.value)}
                required
              />
            </Field>
            <Field id="reg-owner" label="Nama pemilik">
              <input
                id="reg-owner"
                value={ownerName}
                maxLength={100}
                onChange={(e) => setOwnerName(e.target.value)}
                required
              />
            </Field>
            <Field
              id="reg-username"
              label="Username"
              hint="Huruf, angka, titik atau garis bawah (minimal 3 karakter)."
            >
              <input
                id="reg-username"
                value={username}
                pattern="[a-zA-Z0-9._]{3,50}"
                autoComplete="username"
                autoCapitalize="none"
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </Field>
            <Field id="reg-password" label="Password" hint="Minimal 8 karakter.">
              <div className="password-wrap">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  value={password}
                  autoComplete="new-password"
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="secondary"
                  aria-pressed={showPassword}
                  icon={
                    showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />
                  }
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Tutup' : 'Lihat'}
                </Button>
              </div>
            </Field>

            {error && <Banner tone="error">{error}</Banner>}

            <Button
              type="submit"
              size="lg"
              fullWidth
              icon={<UserPlus size={22} aria-hidden />}
              disabled={busy}
            >
              {busy ? 'Mendaftar…' : 'Daftar & Masuk'}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  )
}
