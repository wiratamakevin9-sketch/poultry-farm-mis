import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  SlidersHorizontal,
  Type,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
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

function farmInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return (name.slice(0, 2) || 'PB').toUpperCase()
}

interface TopBarProps {
  user: SessionUser
  farmName?: string
  online?: boolean
  status?: ReactNode
  logoutWarning?: string
  showDrawerTrigger?: boolean
  onOpenDrawer?: () => void
  onLogout: () => void
}

export function TopBar({
  user,
  farmName = 'Peternakan Beneng Bahagia',
  online,
  status,
  logoutWarning,
  showDrawerTrigger = false,
  onOpenDrawer,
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
      <div className="topbar-wrap">
        <header className="topbar glass-surface">
          <div className="topbar__inner">
            <div className="topbar__left">
              {showDrawerTrigger && onOpenDrawer && (
                <button
                  type="button"
                  className="topbar__menu-btn"
                  aria-label="Buka navigasi"
                  onClick={onOpenDrawer}
                >
                  <Menu size={20} aria-hidden />
                  <span>Navigasi</span>
                </button>
              )}
              <div className="topbar__brand">
                <span className="topbar__title">{farmName}</span>
                <span className="topbar__user">
                  {user.full_name} · {user.role === 'OWNER' ? 'Pemilik' : 'Pekerja'}
                </span>
              </div>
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
                <SlidersHorizontal size={18} aria-hidden />
                <span>Menu</span>
              </button>
            </div>
          </div>
          {status && <div className="topbar__sub">{status}</div>}
        </header>
      </div>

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
                icon={<X size={20} aria-hidden />}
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
    <nav className="bottomnav glass-surface" aria-label="Menu utama">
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

interface SideNavProps {
  items: NavItem[]
  farmName?: string
  userRoleLabel?: string
  online?: boolean
  compact?: boolean
  canToggleCompact?: boolean
  onToggleCompact?: () => void
  logoutWarning?: string
  onLogout?: () => void
}

export function SideNav({
  items,
  farmName = 'Peternakan Beneng Bahagia',
  userRoleLabel = 'Pemilik',
  online = true,
  compact = false,
  canToggleCompact = false,
  onToggleCompact,
  logoutWarning,
  onLogout,
}: SideNavProps) {
  const [confirmLogout, setConfirmLogout] = useState(false)
  if (items.length === 0) return null

  return (
    <>
      <aside className={`sidebar-rail glass-surface ${compact ? 'sidebar-rail--compact' : ''}`}>
        <div className="sidebar-rail__brand">
          <div className="sidebar-rail__logo" aria-hidden>
            {farmInitials(farmName)}
          </div>
          <div className="sidebar-rail__brand-text">
            <span className="sidebar-rail__farm">{farmName}</span>
            <span className="sidebar-rail__role">{userRoleLabel}</span>
          </div>
        </div>

        {canToggleCompact && onToggleCompact && (
          <button
            type="button"
            className="sidebar-rail__toggle"
            aria-label={compact ? 'Perluas sidebar' : 'Ringkas sidebar'}
            onClick={onToggleCompact}
          >
            {compact ? <ChevronRight size={18} aria-hidden /> : <ChevronLeft size={18} aria-hidden />}
          </button>
        )}

        <nav className="sidebar-rail__nav" aria-label="Menu samping">
          {items.map((item) => (
            <NavLink
              key={`${item.to}-${item.label}`}
              to={item.to}
              end={item.end}
              title={compact ? item.label : undefined}
              className={({ isActive }) => `sidenav__item ${isActive ? 'active' : ''}`}
            >
              <span className="sidenav__item-left">
                {item.icon}
                <span className="sidenav__label">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="nav-badge">Baru {item.badge}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-rail__footer">
          <div
            className={`sync-status__chip ${online ? 'sync-status__chip--online' : 'sync-status__chip--offline'}`}
            style={{ justifyContent: 'center' }}
          >
            {online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
            <span className="sidebar-rail__footer-text">
              {online ? 'Online · Siap' : 'Tidak ada sinyal'}
            </span>
          </div>
          {onLogout && (
            <Button
              type="button"
              variant="ghost"
              fullWidth
              aria-label="Keluar akun"
              icon={<LogOut size={18} aria-hidden />}
              onClick={() => setConfirmLogout(true)}
            >
              <span className="sidebar-rail__footer-text">Keluar</span>
            </Button>
          )}
        </div>
      </aside>

      {onLogout && (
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
      )}
    </>
  )
}

export function NavDrawer({
  open,
  items,
  farmName = 'Peternakan Beneng Bahagia',
  userRoleLabel = 'Pemilik',
  online = true,
  onClose,
  onLogout,
}: {
  open: boolean
  items: NavItem[]
  farmName?: string
  userRoleLabel?: string
  online?: boolean
  onClose: () => void
  onLogout?: () => void
}) {
  if (!open) return null
  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Menu navigasi"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="drawer-panel glass-surface">
        <div className="row-between">
          <div className="sidebar-rail__brand" style={{ padding: 0 }}>
            <div className="sidebar-rail__logo" aria-hidden>
              {farmInitials(farmName)}
            </div>
            <div className="sidebar-rail__brand-text">
              <span className="sidebar-rail__farm">{farmName}</span>
              <span className="sidebar-rail__role">{userRoleLabel}</span>
            </div>
          </div>
          <Button
            variant="ghost"
            aria-label="Tutup navigasi"
            icon={<X size={20} aria-hidden />}
            onClick={onClose}
          >
            Tutup
          </Button>
        </div>

        <nav className="sidebar-rail__nav" aria-label="Menu samping">
          {items.map((item) => (
            <NavLink
              key={`${item.to}-${item.label}`}
              to={item.to}
              end={item.end}
              onClick={onClose}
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

        <div className="sidebar-rail__footer">
          <div
            className={`sync-status__chip ${online ? 'sync-status__chip--online' : 'sync-status__chip--offline'}`}
            style={{ justifyContent: 'center' }}
          >
            {online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
            <span>{online ? 'Online · Siap' : 'Tidak ada sinyal'}</span>
          </div>
          {onLogout && (
            <Button
              type="button"
              variant="danger"
              fullWidth
              icon={<LogOut size={18} aria-hidden />}
              onClick={() => {
                onClose()
                onLogout()
              }}
            >
              Keluar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
