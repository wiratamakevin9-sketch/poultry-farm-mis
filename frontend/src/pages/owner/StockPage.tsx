import { Package, ShoppingBag } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { EggStock, StockMovement } from '../../api/types'
import NumberField from '../../components/NumberField'
import {
  Badge,
  Banner,
  Button,
  Card,
  GlassCard,
  LinkButton,
  PageHeader,
  Select,
  StatCard,
  StickyPanel,
} from '../../components/ui'
import { farmDate } from '../../lib/farmDate'
import { formatDate, formatNumber } from '../../lib/format'
import { EGG_GRADES, STOCK_ITEMS, type EggGrade } from '../../lib/labels'
import FeedSection from './FeedSection'

const KIND = { DISPOSAL: 'Dibuang', COUNT: 'Hitung fisik', PURCHASE: 'Pembelian' } as const

export default function StockPage() {
  const [stock, setStock] = useState<EggStock | null>(null)
  const [moves, setMoves] = useState<StockMovement[]>([])
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [dispose, setDispose] = useState({ grade: 'WITHHELD' as EggGrade, quantity: '', reason: '' })
  const [count, setCount] = useState({ grade: 'GOOD' as EggGrade, counted: '', reason: '' })

  const load = useCallback(async () => {
    try {
      setStock(await api<EggStock>('/stock/eggs'))
      setMoves(await api<StockMovement[]>('/stock/movements'))
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function post(path: string, body: object, success: string) {
    setMessage(null)
    try {
      await api(path, { method: 'POST', body: JSON.stringify(body) })
      setMessage({ kind: 'success', text: success })
      await load()
      return true
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
      return false
    }
  }

  async function submitDisposal(event: FormEvent) {
    event.preventDefault()
    const ok = await post(
      '/stock/eggs/disposals',
      {
        disposal_date: farmDate(),
        grade: dispose.grade,
        quantity: Number(dispose.quantity),
        reason: dispose.reason,
      },
      'Pembuangan telur dicatat.',
    )
    if (ok) setDispose({ ...dispose, quantity: '', reason: '' })
  }

  async function submitCount(event: FormEvent) {
    event.preventDefault()
    const ok = await post(
      '/stock/eggs/count',
      { grade: count.grade, counted: Number(count.counted), reason: count.reason },
      'Hasil hitung fisik disimpan. Stok disesuaikan.',
    )
    if (ok) setCount({ ...count, counted: '', reason: '' })
  }

  const historyAside = (
    <GlassCard stack>
      <span className="eyebrow">RIWAYAT 30 HARI</span>
      <h2>Pergerakan stok</h2>
      {moves.length === 0 ? (
        <p className="muted">Belum ada pembuangan, pembelian atau hitung fisik.</p>
      ) : (
        <ul className="item-list">
          {moves.map((m, i) => (
            <li key={i} className="stack-sm" style={{ gap: 4 }}>
              <div className="row-between">
                <strong>{STOCK_ITEMS[m.item]}</strong>
                <Badge tone={Number(m.quantity) >= 0 ? 'ok' : 'warn'}>
                  {Number(m.quantity) > 0 ? '+' : ''}
                  {formatNumber(Number(m.quantity), m.item === 'FEED' ? 1 : 0)}
                  {m.item === 'FEED' ? ' kg' : ' butir'}
                </Badge>
              </div>
              <div className="muted">
                {formatDate(m.date)} · {KIND[m.kind]} · {m.by}
                {m.note && ` · ${m.note}`}
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="01 · GUDANG TELUR & PAKAN"
        title="Stok telur & pakan"
        subtitle={`Dihitung dari catatan harian, penjualan, pembuangan dan hitung fisik. Perkiraan ${stock?.egg_weight_g ?? 62} g per butir.`}
        actions={
          <div className="subtabs" role="navigation" aria-label="Stok dan Penjualan">
            <LinkButton to="/pemilik/stok" variant="primary" icon={<Package size={18} aria-hidden />}>
              Stok
            </LinkButton>
            <LinkButton
              to="/pemilik/penjualan"
              variant="ghost"
              icon={<ShoppingBag size={18} aria-hidden />}
            >
              Penjualan
            </LinkButton>
          </div>
        }
      />

      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <div className="kpi-grid">
        {stock?.lines.map((line) => (
          <StatCard
            key={line.grade}
            label={EGG_GRADES[line.grade]}
            value={<span data-testid={`stock-${line.grade}`}>{formatNumber(line.eggs)} butir</span>}
            meta={
              <div className="stack-sm" style={{ gap: 6 }}>
                <span className="muted">± {formatNumber(line.kg, 1)} kg</span>
                {!line.sellable && <Badge tone="bad">Tidak boleh dijual</Badge>}
                {line.eggs < 0 && (
                  <span className="field-error">
                    Minus: periksa catatan atau lakukan hitung fisik.
                  </span>
                )}
              </div>
            }
          />
        ))}
      </div>

      <StickyPanel aside={historyAside}>
        <div className="cards-grid">
          <Card>
            <form className="stack" onSubmit={submitDisposal}>
              <h2>Catat pembuangan telur</h2>
              <Select
                id="dispose-grade"
                label="Jenis telur"
                value={dispose.grade}
                onChange={(e) => setDispose({ ...dispose, grade: e.target.value as EggGrade })}
              >
                {Object.entries(EGG_GRADES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <NumberField
                id="dispose-qty"
                label="Jumlah"
                unit="butir"
                value={dispose.quantity}
                onChange={(v) => setDispose({ ...dispose, quantity: v })}
              />
              <label>
                <span>
                  Alasan <span className="muted">– opsional</span>
                </span>
                <input
                  value={dispose.reason}
                  maxLength={500}
                  placeholder="Contoh: masa henti obat"
                  onChange={(e) => setDispose({ ...dispose, reason: e.target.value })}
                />
              </label>
              <Button
                type="submit"
                size="lg"
                fullWidth
                disabled={!/^\d+$/.test(dispose.quantity) || dispose.quantity === '0'}
              >
                Catat pembuangan
              </Button>
            </form>
          </Card>

          <Card>
            <form className="stack" onSubmit={submitCount}>
              <h2>Hitung fisik (stok opname)</h2>
              <p className="muted">
                Isi jumlah yang benar-benar ada di gudang. Selisihnya dicatat sebagai penyesuaian.
              </p>
              <Select
                id="count-grade"
                label="Jenis telur"
                value={count.grade}
                onChange={(e) => setCount({ ...count, grade: e.target.value as EggGrade })}
              >
                {Object.entries(EGG_GRADES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <NumberField
                id="count-qty"
                label="Jumlah sebenarnya"
                unit="butir"
                value={count.counted}
                onChange={(v) => setCount({ ...count, counted: v })}
              />
              <label>
                <span>
                  Catatan <span className="muted">– opsional</span>
                </span>
                <input
                  value={count.reason}
                  maxLength={500}
                  onChange={(e) => setCount({ ...count, reason: e.target.value })}
                />
              </label>
              <Button type="submit" size="lg" fullWidth disabled={!/^\d+$/.test(count.counted)}>
                Simpan hitung fisik
              </Button>
            </form>
          </Card>
        </div>

        <FeedSection onChange={load} />
      </StickyPanel>
    </div>
  )
}
