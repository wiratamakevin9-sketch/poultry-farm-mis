import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronRight,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const ITEMS = [
  {
    to: '/pemilik/asisten',
    title: 'Asisten peternakan (AI)',
    text: 'Tanya ringkasan produksi, pakan, cuaca, dan peringatan dengan rujukan data',
    icon: <Sparkles size={24} aria-hidden />,
  },
  {
    to: '/pemilik/peternakan',
    title: 'Atur peternakan',
    text: 'Profil peternakan, lokasi cuaca, berat telur & batas stok pakan',
    icon: <Settings size={24} aria-hidden />,
  },
  {
    to: '/pemilik/biosekuriti',
    title: 'Biosekuriti kandang',
    text: 'Riwayat disinfeksi, kebersihan, tamu & hari sejak disinfeksi terakhir',
    icon: <ShieldCheck size={24} aria-hidden />,
  },
  {
    to: '/pemilik/jadwal',
    title: 'Jadwal vaksinasi & pengobatan',
    text: 'Atur jadwal vaksinasi dan catat masa henti obat',
    icon: <Calendar size={24} aria-hidden />,
  },
  {
    to: '/pemilik/penjualan',
    title: 'Penjualan telur',
    text: 'Catat penjualan per pembeli dan kelola daftar pembeli',
    icon: <ShoppingBag size={24} aria-hidden />,
  },
  {
    to: '/pemilik/kandang',
    title: 'Kandang & flock',
    text: 'Tambah dan ubah kandang, mulai atau akhiri flock',
    icon: <Building2 size={24} aria-hidden />,
  },
  {
    to: '/pemilik/pengguna',
    title: 'Pengguna',
    text: 'Akun pekerja dan pemilik, ganti password',
    icon: <Users size={24} aria-hidden />,
  },
  {
    to: '/pemilik/konflik',
    title: 'Konflik data',
    text: 'Data bentrok yang sudah lewat batas waktu pekerja',
    icon: <AlertTriangle size={24} aria-hidden />,
  },
]

/** Pages the owner uses less often, so the phone bottom bar stays clean (PRD §7.3). */
export default function MorePage() {
  return (
    <div className="stack">
      <h1 style={{ marginBottom: 4 }}>Lainnya</h1>
      <div>
        {ITEMS.map((item) => (
          <Link key={item.to} to={item.to} className="house-button">
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <span className="action-tile__icon">{item.icon}</span>
              <span>
                <span className="house-button__name">{item.title}</span>
                <br />
                <span className="muted">{item.text}</span>
              </span>
            </span>
            <ChevronRight size={22} aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  )
}
