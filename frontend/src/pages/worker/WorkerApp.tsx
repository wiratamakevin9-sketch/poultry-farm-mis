import { ClipboardEdit, HeartPulse, Home, ShieldCheck } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { SessionUser } from '../../auth/storage'
import Layout from '../../components/Layout'
import SyncStatus from '../../components/SyncStatus'
import { EmptyState, PageHeader, type NavItem } from '../../components/ui'
import { getDb } from '../../db/db'
import { farmDate } from '../../lib/farmDate'
import { WorkerProvider, useWorker } from '../../sync/WorkerContext'
import ConflictsPage from './ConflictsPage'
import HealthForm from './HealthForm'
import HealthList from './HealthList'
import RecordForm from './RecordForm'
import TodayPanel from './TodayPanel'
import WorkerHome from './WorkerHome'

function BiosecurityPlaceholder() {
  return (
    <>
      <PageHeader
        title="Biosekuriti & Tugas"
        subtitle="Vaksinasi hari ini dan jadwal kebersihan kandang."
        backTo="/"
      />
      <TodayPanel />
      <EmptyState
        icon={<ShieldCheck size={28} aria-hidden />}
        title="Catatan kebersihan & disinfeksi"
        description="Daftar vaksinasi dan obat hari ini tampil di atas. Fitur pencatatan kegiatan biosekuriti lengkap tersedia pada tahap berikutnya."
      />
    </>
  )
}

function WorkerShell() {
  const { user, db, sync } = useWorker()
  const houses = useLiveQuery(
    async () => (await db.houses.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [db],
    [],
  )
  const firstActive = houses.find((h) => h.active_flock)
  const catatPath = firstActive ? `/catat/${firstActive.id}/${farmDate()}` : '/'

  const warning =
    sync.pending > 0
      ? `Ada ${sync.pending} data yang belum terkirim. Data tetap aman di HP ini dan ` +
        'akan dikirim setelah Anda masuk lagi.'
      : undefined

  // 4-tab worker bottom bar (PRD §7.3)
  const bottomItems: NavItem[] = [
    { to: '/', label: 'Beranda', icon: <Home size={24} aria-hidden />, end: true },
    { to: catatPath, label: 'Catat', icon: <ClipboardEdit size={24} aria-hidden /> },
    { to: '/kesehatan', label: 'Lapor Ayam', icon: <HeartPulse size={24} aria-hidden /> },
    { to: '/biosekuriti', label: 'Biosekuriti', icon: <ShieldCheck size={24} aria-hidden /> },
  ]

  return (
    <Layout
      user={user}
      farmName={user.farm_name || 'Peternakan Beneng Bahagia'}
      bottomItems={bottomItems}
      status={<SyncStatus />}
      logoutWarning={warning}
    >
      <Routes>
        <Route path="/" element={<WorkerHome />} />
        <Route path="/catat/:houseId/:date" element={<RecordForm />} />
        <Route path="/konflik" element={<ConflictsPage />} />
        <Route path="/kesehatan" element={<HealthList />} />
        <Route path="/kesehatan/baru" element={<HealthForm />} />
        <Route path="/biosekuriti" element={<BiosecurityPlaceholder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function WorkerApp({ user }: { user: SessionUser }) {
  const db = useMemo(() => getDb(user.id), [user.id])
  return (
    <WorkerProvider user={user} db={db}>
      <WorkerShell />
    </WorkerProvider>
  )
}
