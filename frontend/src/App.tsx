import {
  Calendar,
  ClipboardList,
  HeartPulse,
  Home,
  LayoutGrid,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { SessionUser } from './auth/storage'
import { useSession } from './auth/useSession'
import Layout from './components/Layout'
import { Skeleton, type NavItem } from './components/ui'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import TestDataPage from './pages/TestDataPage'
import AssistantPage from './pages/owner/AssistantPage'
import FarmSettingsPage from './pages/owner/FarmSettingsPage'
import HousesPage from './pages/owner/HousesPage'
import MorePage from './pages/owner/MorePage'
import OwnerAlertDetail from './pages/owner/OwnerAlertDetail'
import OwnerBiosecurityPage from './pages/owner/OwnerBiosecurityPage'
import OwnerConflictsPage from './pages/owner/OwnerConflictsPage'
import OwnerHealthDetail from './pages/owner/OwnerHealthDetail'
import OwnerHealthPage from './pages/owner/OwnerHealthPage'
import RecordsPage from './pages/owner/RecordsPage'
import SalesPage from './pages/owner/SalesPage'
import SchedulePage from './pages/owner/SchedulePage'
import StockPage from './pages/owner/StockPage'
import UsersPage from './pages/owner/UsersPage'
import { useNewHealthCount } from './pages/owner/useNewHealthCount'
import WorkerApp from './pages/worker/WorkerApp'

// Charts (Recharts) are only for the owner; workers' phones never load this chunk.
const DashboardPage = lazy(() => import('./pages/owner/DashboardPage'))

export default function App() {
  const session = useSession()

  if (!session) {
    return (
      <Routes>
        <Route path="/daftar" element={<RegisterPage />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    )
  }

  if (session.user.role === 'OWNER') return <OwnerApp user={session.user} />
  return <WorkerApp user={session.user} />
}

function OwnerApp({ user }: { user: SessionUser }) {
  const newHealth = useNewHealthCount()

  // Phone bottom nav: 5 tabs (PRD §7.3)
  const bottomItems: NavItem[] = [
    { to: '/pemilik/dashboard', label: 'Beranda', icon: <Home size={24} aria-hidden /> },
    { to: '/pemilik/catatan', label: 'Catatan', icon: <ClipboardList size={24} aria-hidden /> },
    {
      to: '/pemilik/kesehatan',
      label: 'Kesehatan',
      icon: <HeartPulse size={24} aria-hidden />,
      badge: newHealth,
    },
    { to: '/pemilik/stok', label: 'Stok & Jual', icon: <Package size={24} aria-hidden /> },
    { to: '/pemilik/lainnya', label: 'Lainnya', icon: <LayoutGrid size={24} aria-hidden /> },
  ]

  // Desktop side nav (>= 768px): same entries + direct shortcuts
  const sideItems: NavItem[] = [
    { to: '/pemilik/dashboard', label: 'Beranda', icon: <Home size={22} aria-hidden /> },
    { to: '/pemilik/catatan', label: 'Catatan harian', icon: <ClipboardList size={22} aria-hidden /> },
    {
      to: '/pemilik/kesehatan',
      label: 'Kesehatan',
      icon: <HeartPulse size={22} aria-hidden />,
      badge: newHealth,
    },
    { to: '/pemilik/stok', label: 'Stok', icon: <Package size={22} aria-hidden /> },
    { to: '/pemilik/penjualan', label: 'Penjualan', icon: <ShoppingBag size={22} aria-hidden /> },
    { to: '/pemilik/jadwal', label: 'Jadwal & Obat', icon: <Calendar size={22} aria-hidden /> },
    { to: '/pemilik/biosekuriti', label: 'Biosekuriti', icon: <ShieldCheck size={22} aria-hidden /> },
    { to: '/pemilik/asisten', label: 'Asisten AI', icon: <Sparkles size={22} aria-hidden /> },
    { to: '/pemilik/lainnya', label: 'Lainnya', icon: <LayoutGrid size={22} aria-hidden /> },
  ]

  return (
    <Layout
      user={user}
      farmName={user.farm_name || 'Peternakan Beneng Bahagia'}
      bottomItems={bottomItems}
      sideItems={sideItems}
    >
      <Routes>
        <Route
          path="/pemilik/dashboard"
          element={
            <Suspense fallback={<Skeleton lines={4} />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route path="/pemilik/catatan" element={<RecordsPage />} />
        <Route path="/pemilik/konflik" element={<OwnerConflictsPage />} />
        <Route path="/pemilik/kesehatan" element={<OwnerHealthPage />} />
        <Route path="/pemilik/kesehatan/peringatan/:id" element={<OwnerAlertDetail />} />
        <Route path="/pemilik/kesehatan/:id" element={<OwnerHealthDetail />} />
        <Route path="/pemilik/jadwal" element={<SchedulePage />} />
        <Route path="/pemilik/biosekuriti" element={<OwnerBiosecurityPage />} />
        <Route path="/pemilik/asisten" element={<AssistantPage />} />
        <Route path="/pemilik/penjualan" element={<SalesPage />} />
        <Route path="/pemilik/stok" element={<StockPage />} />
        <Route path="/pemilik/lainnya" element={<MorePage />} />
        <Route path="/pemilik/peternakan" element={<FarmSettingsPage />} />
        <Route path="/pemilik/kandang" element={<HousesPage />} />
        <Route path="/pemilik/pengguna" element={<UsersPage />} />
        <Route path="/pemilik/testing-data" element={<TestDataPage backTo="/pemilik/lainnya" />} />
        <Route path="*" element={<Navigate to="/pemilik/dashboard" replace />} />
      </Routes>
    </Layout>
  )
}
