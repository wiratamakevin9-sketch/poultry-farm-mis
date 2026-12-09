import { useEffect, useState, type ReactNode } from 'react'
import { saveSession, type SessionUser } from '../auth/storage'
import { BottomNav, SideNav, TopBar, type NavItem } from './ui'

function useIsDesktop(): boolean {
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : false
  const [desktop, setDesktop] = useState(get)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = (e: MediaQueryListEvent) => setDesktop(e.matches)
    setDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return desktop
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

export default function Layout({
  user,
  farmName,
  bottomItems = [],
  sideItems = [],
  status,
  logoutWarning,
  children,
}: Props) {
  const isDesktop = useIsDesktop()
  const showSide = isDesktop && sideItems.length > 0
  const showBottom = !showSide && bottomItems.length > 0

  return (
    <div className={`app-shell ${showSide ? 'app-shell--with-side' : ''}`}>
      <TopBar
        user={user}
        farmName={farmName}
        status={status}
        logoutWarning={logoutWarning}
        onLogout={() => saveSession(null)}
      />
      <div className="app-body">
        {showSide && <SideNav items={sideItems} />}
        <main className="page">{children}</main>
      </div>
      {showBottom && <BottomNav items={bottomItems} />}
    </div>
  )
}
