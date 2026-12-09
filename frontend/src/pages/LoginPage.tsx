import { CheckCircle2, Eye, EyeOff, LogIn, ShieldCheck, UserPlus, WifiOff } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, NetworkError, authConfig, login } from '../api/client'
import { Badge, Banner, Button, Field, GlassCard, LinkButton } from '../components/ui'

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
    <main className="auth-shell">
      <section className="auth-hero glass-surface" aria-label="Tentang aplikasi">
        <span className="eyebrow">SISTEM MANAJEMEN PETERNAKAN</span>
        <h2 style={{ fontSize: 'clamp(28px, 3vw, 42px)', lineHeight: 1.12, letterSpacing: '-0.025em' }}>
          Catat produksi harian, pantau kesehatan, tetap jalan tanpa sinyal.
        </h2>
        <p className="muted">
          Dirancang sederhana untuk pekerja kandang dan pemilik peternakan ayam petelur. Data
          tersimpan aman di HP lalu terkirim otomatis begitu sinyal kembali.
        </p>
        <div className="row">
          <Badge tone="ok" icon={<WifiOff size={15} aria-hidden />}>
            Siap tanpa sinyal
          </Badge>
          <Badge tone="ok" icon={<ShieldCheck size={15} aria-hidden />}>
            Peringatan dini offline
          </Badge>
          <Badge tone="ok" icon={<CheckCircle2 size={15} aria-hidden />}>
            Ringkasan mingguan otomatis
          </Badge>
        </div>
      </section>

      <GlassCard className="auth-card">
        <div className="stack-sm" style={{ gap: 6 }}>
          <span className="eyebrow">MASUK AKUN</span>
          <h1 style={{ fontSize: 'clamp(26px, 2.2vw, 32px)' }}>Peternakan Beneng Bahagia</h1>
          <p className="muted">Masuk untuk mencatat data harian kandang.</p>
        </div>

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
            <div className="password-row">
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
                icon={showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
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
            icon={<LogIn size={20} aria-hidden />}
            disabled={busy}
          >
            {busy ? 'Memproses…' : 'Masuk'}
          </Button>
        </form>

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
      </GlassCard>
    </main>
  )
}
