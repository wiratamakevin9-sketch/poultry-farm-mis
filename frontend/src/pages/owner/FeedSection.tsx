import { Wheat } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { FeedBatch, FeedStock } from '../../api/types'
import NumberField from '../../components/NumberField'
import { Badge, Banner, Button, Card, StatCard } from '../../components/ui'
import { farmDate } from '../../lib/farmDate'
import { formatDate, formatNumber } from '../../lib/format'
import { parseDecimal } from '../../lib/validation'

/** UC14: Feed stock & batches (FIFO consumption, per-batch weighing, 7-day warning). */
export default function FeedSection({ onChange }: { onChange: () => void }) {
  const today = farmDate()
  const [feed, setFeed] = useState<FeedStock | null>(null)
  const [batches, setBatches] = useState<FeedBatch[]>([])
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [purchase, setPurchase] = useState({
    received_date: today,
    feed_type: 'Pakan layer',
    batch_code: '',
    quantity_kg: '',
    supplier: '',
    price_total: '',
    expiry_date: '',
  })
  const [counted, setCounted] = useState('')
  const [weighBatchId, setWeighBatchId] = useState<string | null>(null)
  const [weighKg, setWeighKg] = useState('')

  const load = useCallback(async () => {
    try {
      const [f, b] = await Promise.all([
        api<FeedStock>('/stock/feed'),
        api<FeedBatch[]>('/stock/feed/batches'),
      ])
      setFeed(f)
      setBatches(b)
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const kg = parseDecimal(purchase.quantity_kg)
  const price = purchase.price_total.trim() === '' ? null : parseDecimal(purchase.price_total)

  async function submitPurchase(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    try {
      await api<FeedBatch>('/stock/feed/batches', {
        method: 'POST',
        body: JSON.stringify({
          feed_type: purchase.feed_type.trim() || 'Pakan layer',
          supplier: purchase.supplier.trim(),
          batch_code: purchase.batch_code.trim(),
          received_date: purchase.received_date,
          quantity_kg: kg,
          price_total: price,
          expiry_date: purchase.expiry_date || null,
        }),
      })
      setMessage({
        kind: 'success',
        text: `Pembelian ${formatNumber(kg ?? 0, 1)} kg pakan dicatat.`,
      })
      setPurchase({
        ...purchase,
        quantity_kg: '',
        price_total: '',
        batch_code: '',
        expiry_date: '',
      })
      await load()
      onChange()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  async function submitCount(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    try {
      await api<FeedStock>('/stock/feed/count', {
        method: 'POST',
        body: JSON.stringify({ counted_kg: parseDecimal(counted) }),
      })
      setMessage({ kind: 'success', text: 'Hasil timbang pakan disimpan. Stok disesuaikan.' })
      setCounted('')
      await load()
      onChange()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  async function submitBatchWeigh(event: FormEvent) {
    event.preventDefault()
    if (!weighBatchId) return
    setMessage(null)
    try {
      await api<FeedBatch>(`/stock/feed/batches/${weighBatchId}/count`, {
        method: 'POST',
        body: JSON.stringify({ counted_kg: parseDecimal(weighKg), reason: 'Timbang ulang batch' }),
      })
      setMessage({ kind: 'success', text: 'Hasil timbang batch pakan disimpan.' })
      setWeighBatchId(null)
      setWeighKg('')
      await load()
      onChange()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  return (
    <div className="stack">
      <div>
        <span className="eyebrow">UC14 · STOK PAKAN &amp; BATCH FIFO</span>
        <h2>Stok &amp; Batch Pakan</h2>
      </div>
      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}
      {feed && (
        <div className="kpi-grid">
          <StatCard
            label="Total sisa pakan"
            value={
              <span data-testid="feed-stock">{formatNumber(Number(feed.stock_kg), 1)} kg</span>
            }
            hint={`Pemakaian rata-rata 7 hari: ${formatNumber(Number(feed.per_day_kg), 1)} kg/hari`}
            tone={feed.low ? 'bad' : 'ok'}
            icon={<Wheat size={18} aria-hidden />}
          />
          {feed.days_left !== null && (
            <StatCard
              label="Estimasi kecukupan"
              value={`${formatNumber(Math.max(0, feed.days_left), 1)} hari`}
              hint={
                feed.low
                  ? 'Stok pakan menipis (kurang dari batas aman). Segera beli pakan.'
                  : 'Stok dalam batas aman'
              }
              tone={feed.low ? 'bad' : 'ok'}
            />
          )}
        </div>
      )}
      {feed?.low && (
        <Banner tone="error">
          Stok pakan menipis (kurang dari batas aman). Segera beli pakan.
        </Banner>
      )}

      {batches.length > 0 && (
        <Card stack>
          <h2>Daftar batch pakan (urutan FIFO)</h2>
          <ul className="item-list">
            {batches.map((b) => {
              const rem = Number(b.remaining_kg)
              return (
                <li key={b.id} className="stack stack--tight">
                  <div className="row--between">
                    <strong>
                      {b.feed_type}
                      {b.batch_code ? ` · ${b.batch_code}` : ''}
                    </strong>
                    <Badge tone={rem > 0 ? 'ok' : 'neutral'}>
                      Sisa {formatNumber(rem, 1)} kg
                    </Badge>
                  </div>
                  <span className="muted">
                    Masuk {formatDate(b.received_date)} · Awal{' '}
                    {formatNumber(Number(b.quantity_kg), 1)} kg
                    {b.supplier && ` · ${b.supplier}`}
                    {b.expiry_date && ` · Kedaluwarsa ${formatDate(b.expiry_date)}`}
                  </span>
                  {weighBatchId === b.id ? (
                    <form className="stack stack--tight" onSubmit={submitBatchWeigh}>
                      <NumberField
                        id={`weigh-${b.id}`}
                        label="Sisa sebenarnya batch ini"
                        unit="kg"
                        decimal
                        value={weighKg}
                        onChange={setWeighKg}
                      />
                      <div className="row">
                        <Button type="submit" disabled={parseDecimal(weighKg) === null}>
                          Simpan timbang batch
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setWeighBatchId(null)
                            setWeighKg('')
                          }}
                        >
                          Batal
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      variant="secondary"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => {
                        setWeighBatchId(b.id)
                        setWeighKg(String(Math.max(0, rem)).replace('.', ','))
                      }}
                    >
                      Timbang batch ini
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <div className="grid-2">
        <Card>
          <form className="stack" onSubmit={submitPurchase}>
            <h2>Catat pembelian pakan (batch baru)</h2>
            <div className="grid-2">
              <label>
                Tanggal terima
                <input
                  type="date"
                  value={purchase.received_date}
                  max={today}
                  required
                  onChange={(e) => setPurchase({ ...purchase, received_date: e.target.value })}
                />
              </label>
              <label>
                Jenis pakan
                <input
                  value={purchase.feed_type}
                  maxLength={100}
                  required
                  onChange={(e) => setPurchase({ ...purchase, feed_type: e.target.value })}
                />
              </label>
            </div>
            <div className="grid-2">
              <label>
                <span>
                  Kode batch / lot <span className="muted">– opsional</span>
                </span>
                <input
                  value={purchase.batch_code}
                  maxLength={100}
                  placeholder="Contoh: LOT-2026-12"
                  onChange={(e) => setPurchase({ ...purchase, batch_code: e.target.value })}
                />
              </label>
              <label>
                <span>
                  Pemasok <span className="muted">– opsional</span>
                </span>
                <input
                  value={purchase.supplier}
                  maxLength={100}
                  onChange={(e) => setPurchase({ ...purchase, supplier: e.target.value })}
                />
              </label>
            </div>
            <NumberField
              id="feed-kg"
              label="Jumlah"
              unit="kg"
              decimal
              value={purchase.quantity_kg}
              onChange={(v) => setPurchase({ ...purchase, quantity_kg: v })}
            />
            <div className="grid-2">
              <NumberField
                id="feed-price"
                label="Total harga"
                unit="Rp"
                decimal
                optional
                value={purchase.price_total}
                onChange={(v) => setPurchase({ ...purchase, price_total: v })}
              />
              <label>
                <span>
                  Kedaluwarsa <span className="muted">– opsional</span>
                </span>
                <input
                  type="date"
                  value={purchase.expiry_date}
                  onChange={(e) => setPurchase({ ...purchase, expiry_date: e.target.value })}
                />
              </label>
            </div>
            <Button type="submit" size="lg" fullWidth disabled={kg === null || kg <= 0}>
              Simpan pembelian
            </Button>
          </form>
        </Card>

        <Card>
          <form className="stack" onSubmit={submitCount}>
            <h2>Timbang total pakan di gudang</h2>
            <p className="muted">
              Cocokkan catatan stok dengan hasil timbang fisik di gudang agar sisa pakan selalu
              akurat.
            </p>
            <NumberField
              id="feed-count"
              label="Pakan sebenarnya"
              unit="kg"
              decimal
              value={counted}
              onChange={setCounted}
            />
            <Button type="submit" size="lg" fullWidth disabled={parseDecimal(counted) === null}>
              Simpan hasil timbang
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
