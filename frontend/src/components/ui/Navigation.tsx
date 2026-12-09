import { LogOut, SlidersHorizontal, Type, Wifi, WifiOff, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import type { SessionUser } from '../../auth/storage'
import { applyTextSize, loadTextSize, TEXT_SIZE_LABELS, type TextSize } from '../../lib/textSize'
import { Button } from './Button'
import { ConfirmSheet } from './ConfirmSheet'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  badge?: number
  end?: boolean
}

interface TopBarProps {
  user: SessionUser
  farmName?: string
  online?: boolean
  status?: ReactNode
  logoutWarning?: string
  onLogout: () => void
}

export function TopBar({
  user,
  farmName = 'Peternakan Beneng Bahagia',
  online,
  status,
  logoutWarning,
  onLogout,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [textSize, setTextSize] = useState<TextSize>(() => loadTextSize())

  function pickSize(size: TextSize) {
    setTextSize(size)
    applyTextSize(size)
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__brand">
            <span className="topbar__title">{farmName}</span>
            <span className="topbar__user">{user.full_name}</span>
          </div>
          <div className="topbar__actions">
            {online !== undefined && (
              <span
                className={`sync-status__chip ${online ? 'sync-status__chip--online' : 'sync-status__chip--offline'}`}
              >
                {online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
                <span>{online ? 'Online' : 'Tidak ada sinyal'}</span>
              </span>
            )}
            <button
              type="button"
              className="topbar__menu-btn"
              aria-label="Menu profil dan pengaturan"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <SlidersHorizontal size={20} aria-hidden />
              <span>Menu</span>
            </button>
          </div>
        </div>
        {status && <div className="topbar__sub">{status}</div>}
      </header>

      {menuOpen && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-menu-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false)
          }}
        >
          <div className="sheet">
            <div className="row row--between">
              <div>
                <h2 id="profile-menu-title" style={{ margin: 0 }}>
                  {user.full_name}
                </h2>
                <span className="muted">
                  {user.username} · {user.role === 'OWNER' ? 'Pemilik' : 'Pekerja'}
                </span>
              </div>
              <Button
                variant="ghost"
                aria-label="Tutup menu"
                icon={<X size={22} aria-hidden />}
                onClick={() => setMenuOpen(false)}
              >
                Tutup
              </Button>
            </div>

            <div className="stack stack--tight">
              <div className="row">
                <Type size={20} aria-hidden />
                <strong>Ukuran huruf</strong>
              </div>
              <div className="text-size-group" role="group" aria-label="Ukuran huruf">
                {(['normal', 'large', 'xlarge'] as TextSize[]).map((size) => (
                  <Button
                    key={size}
                    type="button"
                    variant={textSize === size ? 'primary' : 'secondary'}
                    aria-pressed={textSize === size}
                    onClick={() => pickSize(size)}
                  >
                    {TEXT_SIZE_LABELS[size]}
                  </Button>
                ))}
              </div>
            </div>

            <Button
              variant="danger"
              size="lg"
              fullWidth
              icon={<LogOut size={20} aria-hidden />}
              onClick={() => {
                setMenuOpen(false)
                setConfirmLogout(true)
              }}
            >
              Keluar
            </Button>
          </div>
        </div>
      )}

      <ConfirmSheet
        open={confirmLogout}
        title="Keluar dari aplikasi?"
        message={
          logoutWarning
            ? `${logoutWarning} Anda tetap bisa masuk kembali nanti.`
            : 'Anda akan keluar dari akun ini di perangkat ini.'
        }
        confirmLabel="Ya, keluar"
        cancelLabel="Batal"
        danger
        onConfirm={() => {
          setConfirmLogout(false)
          onLogout()
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </>
  )
}

export function BottomNav({ items }: { items: NavItem[] }) {
  if (items.length === 0) return null
  return (
    <nav className="bottomnav" aria-label="Menu utama">
      {items.map((item) => (
        <NavLink
          key={`${item.to}-${item.label}`}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `bottomnav__item ${isActive ? 'active' : ''}`}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.badge !== undefined && item.badge > 0 && (
            <span className="bottomnav__badge" aria-label={`Baru ${item.badge}`}>
              Baru {item.badge}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function SideNav({ items }: { items: NavItem[] }) {
  if (items.length === 0) return null
  return (
    <nav className="sidenav" aria-label="Menu samping">
      {items.map((item) => (
        <NavLink
          key={`${item.to}-${item.label}`}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `sidenav__item ${isActive ? 'active' : ''}`}
        >
          <span className="sidenav__item-left">
            {item.icon}
            <span>{item.label}</span>
          </span>
          {item.badge !== undefined && item.badge > 0 && (
            <span className="nav-badge">Baru {item.badge}</span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
