import { ArrowLeft, Building2, Eye, EyeOff, ShieldCheck, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, NetworkError, registerOwner } from '../api/client'
import { Badge, Banner, Button, Field, GlassCard } from '../components/ui'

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
    <main className="auth-shell">
      <section className="auth-hero glass-surface" aria-label="Pendaftaran pemilik">
        <span className="eyebrow">UC1 · PENDAFTARAN PEMILIK</span>
        <h2 style={{ fontSize: 'clamp(28px, 3vw, 42px)', lineHeight: 1.12, letterSpacing: '-0.025em' }}>
          Mulai catat peternakan Anda sendiri dalam satu menit.
        </h2>
        <p className="muted">
          Setiap peternakan terpisah datanya secara penuh. Setelah mendaftar, Anda dapat mengatur
          profil peternakan, menambah kandang, dan membuat akun untuk pekerja.
        </p>
        <div className="row">
          <Badge tone="ok" icon={<Building2 size={15} aria-hidden />}>
            Data peternakan terisolasi
          </Badge>
          <Badge tone="ok" icon={<ShieldCheck size={15} aria-hidden />}>
            Akun pekerja dikelola pemilik
          </Badge>
        </div>
      </section>

      <GlassCard className="auth-card">
        <Link className="tap-link" to="/masuk">
          <ArrowLeft size={20} aria-hidden />
          <span>Kembali ke halaman masuk</span>
        </Link>

        <div className="stack-sm" style={{ gap: 6 }}>
          <span className="eyebrow">AKUN BARU</span>
          <h1 style={{ fontSize: 'clamp(26px, 2.2vw, 32px)' }}>Daftar peternakan baru</h1>
          <p className="muted">
            Untuk pemilik peternakan. Akun pekerja dibuat nanti oleh pemilik di menu Pengguna.
          </p>
        </div>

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
            <div className="password-row">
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
            icon={<UserPlus size={20} aria-hidden />}
            disabled={busy}
          >
            {busy ? 'Mendaftar…' : 'Daftar & Masuk'}
          </Button>
        </form>
      </GlassCard>
    </main>
  )
}
