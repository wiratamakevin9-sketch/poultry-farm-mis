import { BookOpen, ClipboardEdit, FlaskConical, HeartPulse, Home, Mic, ShieldCheck } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { SessionUser } from '../../auth/storage'
import Layout from '../../components/Layout'
import SyncStatus from '../../components/SyncStatus'
import { type NavItem } from '../../components/ui'
import { getDb, setMeta } from '../../db/db'
import { farmDate } from '../../lib/farmDate'
import { resetLocalFarmCache } from '../../sync/engine'
import { WorkerProvider, useWorker } from '../../sync/WorkerContext'
import TestDataPage from '../TestDataPage'
import BiosecurityPage from './BiosecurityPage'
import ConflictsPage from './ConflictsPage'
import HealthForm from './HealthForm'
import HealthList from './HealthList'
import NotebookPhotoPage from './NotebookPhotoPage'
import RecordForm from './RecordForm'
import VoiceNotePage from './VoiceNotePage'
import WorkerHome from './WorkerHome'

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

  // Desktop side items (>=1024px) + Tablet drawer items (768-1023px)
  const sideItems: NavItem[] = [
    { to: '/', label: 'Beranda', icon: <Home size={20} aria-hidden />, end: true },
    { to: catatPath, label: 'Catat harian', icon: <ClipboardEdit size={20} aria-hidden /> },
    { to: '/kesehatan', label: 'Lapor ayam', icon: <HeartPulse size={20} aria-hidden /> },
    { to: '/biosekuriti', label: 'Biosekuriti', icon: <ShieldCheck size={20} aria-hidden /> },
    { to: '/buku', label: 'Foto buku', icon: <BookOpen size={20} aria-hidden /> },
    { to: '/suara', label: 'Catatan suara', icon: <Mic size={20} aria-hidden /> },
    { to: '/testing-data', label: 'Data testing', icon: <FlaskConical size={20} aria-hidden /> },
  ]

  async function refreshWorkerAfterTestData(dataEpoch: number) {
    await resetLocalFarmCache(db)
    await setMeta(db, 'data_epoch', dataEpoch)
    await sync.sync()
  }

  return (
    <Layout
      user={user}
      farmName={user.farm_name || 'Peternakan Beneng Bahagia'}
      bottomItems={bottomItems}
      sideItems={sideItems}
      status={<SyncStatus />}
      logoutWarning={warning}
    >
      <Routes>
        <Route path="/" element={<WorkerHome />} />
        <Route path="/catat/:houseId/:date" element={<RecordForm />} />
        <Route path="/konflik" element={<ConflictsPage />} />
        <Route path="/kesehatan" element={<HealthList />} />
        <Route path="/kesehatan/baru" element={<HealthForm />} />
        <Route path="/biosekuriti" element={<BiosecurityPage />} />
        <Route path="/buku" element={<NotebookPhotoPage />} />
        <Route path="/suara" element={<VoiceNotePage />} />
        <Route
          path="/testing-data"
          element={<TestDataPage backTo="/" onAfterChange={refreshWorkerAfterTestData} />}
        />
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
