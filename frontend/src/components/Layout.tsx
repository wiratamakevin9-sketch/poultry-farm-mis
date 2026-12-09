import { useEffect, useState, type ReactNode } from 'react'
import { saveSession, type SessionUser } from '../auth/storage'
import { BottomNav, NavDrawer, SideNav, TopBar, type NavItem } from './ui'

type ViewportTier = 'phone' | 'tablet' | 'compact' | 'desktop'

function detectTier(): ViewportTier {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'phone'
  if (window.matchMedia('(min-width: 1280px)').matches) return 'desktop'
  if (window.matchMedia('(min-width: 1024px)').matches) return 'compact'
  if (window.matchMedia('(min-width: 768px)').matches) return 'tablet'
  return 'phone'
}

function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(detectTier)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const queries = [
      window.matchMedia('(min-width: 768px)'),
      window.matchMedia('(min-width: 1024px)'),
      window.matchMedia('(min-width: 1280px)'),
    ]
    const update = () => setTier(detectTier())
    update()
    queries.forEach((mq) => mq.addEventListener('change', update))
    return () => queries.forEach((mq) => mq.removeEventListener('change', update))
  }, [])
  return tier
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

interface Props {
  user: SessionUser
  farmName?: string
  bottomItems?: NavItem[]
  sideItems?: NavItem[]
  status?: ReactNode
  logoutWarning?: string
  children: ReactNode
}

/**
 * Redesign V2 Responsive AppShell:
 * - >= 1280px: full floating glass sidebar + floating glass topbar + full-width fluid workspace
 * - 1024-1279px: compact glass sidebar (expandable) + floating topbar
 * - 768-1023px: tablet slide-over glass drawer + floating topbar
 * - < 768px: phone single column + floating glass bottom tab bar
 */
export default function Layout({
  user,
  farmName,
  bottomItems = [],
  sideItems = [],
  status,
  logoutWarning,
  children,
}: Props) {
  const tier = useViewportTier()
  const online = useOnlineStatus()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [compactExpanded, setCompactExpanded] = useState(false)

  const navForSide = sideItems.length > 0 ? sideItems : bottomItems
  const showSide = (tier === 'desktop' || tier === 'compact') && navForSide.length > 0
  const isCompactSide = tier === 'compact' && !compactExpanded
  const showDrawerTrigger = tier === 'tablet' && navForSide.length > 0
  const showBottom = tier === 'phone' && bottomItems.length > 0

  const shellCls = [
    'app-shell',
    showSide && (isCompactSide ? 'app-shell--side-compact' : 'app-shell--side-full'),
  ]
    .filter(Boolean)
    .join(' ')

  const roleLabel = user.role === 'OWNER' ? 'Pemilik Peternakan' : 'Pekerja Kandang'

  return (
    <div className={shellCls}>
      <div className="app-shell__frame">
        {showSide && (
          <SideNav
            items={navForSide}
            farmName={farmName}
            userRoleLabel={roleLabel}
            online={online}
            compact={isCompactSide}
            canToggleCompact={tier === 'compact'}
            onToggleCompact={() => setCompactExpanded((x) => !x)}
            logoutWarning={logoutWarning}
            onLogout={() => saveSession(null)}
          />
        )}

        <div className="app-workspace">
          <TopBar
            user={user}
            farmName={farmName}
            online={status ? undefined : online}
            status={status}
            logoutWarning={logoutWarning}
            showDrawerTrigger={showDrawerTrigger}
            onOpenDrawer={() => setDrawerOpen(true)}
            onLogout={() => saveSession(null)}
          />
          <main className="page">{children}</main>
        </div>
      </div>

      {showDrawerTrigger && (
        <NavDrawer
          open={drawerOpen}
          items={navForSide}
          farmName={farmName}
          userRoleLabel={roleLabel}
          online={online}
          onClose={() => setDrawerOpen(false)}
          onLogout={() => saveSession(null)}
        />
      )}

      {showBottom && <BottomNav items={bottomItems} />}
    </div>
  )
}
