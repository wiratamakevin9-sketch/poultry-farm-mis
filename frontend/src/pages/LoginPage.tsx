import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, NetworkError, authConfig, login } from '../api/client'
import { Banner, Button, Card, Field, LinkButton } from '../components/ui'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [registrationEnabled, setRegistrationEnabled] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    authConfig()
      .then((c) => setRegistrationEnabled(c.registration_enabled))
      .catch(() => {})
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      if (err instanceof NetworkError) {
        setError('Masuk pertama kali membutuhkan internet. Coba lagi saat ada sinyal.')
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
    <main className="page" style={{ maxWidth: 460, paddingTop: 40 }}>
      <div className="stack">
        <div>
          <h1 style={{ marginBottom: 4 }}>Peternakan Beneng Bahagia</h1>
          <p className="muted" style={{ margin: 0 }}>
            Masuk untuk mencatat data harian kandang.
          </p>
        </div>

        <Card>
          <form className="stack" onSubmit={submit}>
            <Field id="login-username" label="Username">
              <input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                required
              />
            </Field>

            <Field id="login-password" label="Password">
              <div className="password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <Button
                  type="button"
                  variant="secondary"
                  aria-pressed={showPassword}
                  icon={showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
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
              icon={<LogIn size={22} aria-hidden />}
              disabled={busy}
            >
              {busy ? 'Memproses…' : 'Masuk'}
            </Button>
          </form>
        </Card>

        {registrationEnabled && (
          <LinkButton
            to="/daftar"
            variant="secondary"
            size="lg"
            fullWidth
            icon={<UserPlus size={20} aria-hidden />}
          >
            Daftar peternakan baru
          </LinkButton>
        )}
      </div>
    </main>
  )
}
