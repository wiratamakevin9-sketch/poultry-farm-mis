import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  CloudSun,
  Cpu,
  Download,
  FileText,
  Minus,
  RefreshCw,
  Sparkles,
  Table,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, apiBlob } from '../../api/client'
import type { DashboardAlerts, House, WeeklyReport, WeeklyRow } from '../../api/types'
import {
  Badge,
  Banner,
  Button,
  Card,
  GlassCard,
  Skeleton,
  StatCard,
  StickyPanel,
} from '../../components/ui'
import { farmDate } from '../../lib/farmDate'
import { formatDate, formatNumber } from '../../lib/format'
import { downloadBlob } from '../../lib/share'
import TrendChart, { type TrendPoint } from './TrendChart'

type Measure = 'hdp' | 'fcr' | 'mortality_pct'

function shortDate(iso: string): string {
  return formatDate(iso).replace(/ \d{4}$/, '')
}

function series(report: WeeklyReport, measure: Measure): TrendPoint[] {
  return report.weeks.map((week) => {
    const point: TrendPoint = { week: shortDate(week) }
    for (const row of report.rows.filter((r) => r.week_start === week)) {
      point[row.house_name] = row[measure]
    }
    return point
  })
}

function perDay(row: WeeklyRow | undefined): number | null {
  return row && row.days > 0 ? Math.round(row.eggs / row.days) : null
}

function TrendMeta({
  value,
  previous,
  unit,
  digits,
  lowerIsBetter = false,
}: {
  value: number | null | undefined
  previous: number | null | undefined
  unit: string
  digits: number
  lowerIsBetter?: boolean
}) {
  const change = value != null && previous != null ? value - previous : null
  if (change === null) return <span className="muted">Belum ada pembanding</span>
  const better = change === 0 ? null : (change < 0) === lowerIsBetter
  const cls = [
    'kpi__change',
    better === true && 'kpi__change--better',
    better === false && 'kpi__change--worse',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={cls}>
      {change > 0 ? (
        <ArrowUpRight size={16} aria-hidden />
      ) : change < 0 ? (
        <ArrowDownRight size={16} aria-hidden />
      ) : (
        <Minus size={16} aria-hidden />
      )}
      <span>
        {formatNumber(Math.abs(change), digits)}
        {unit} dari minggu lalu
        {better === null ? '' : better ? ' (lebih baik)' : ' (lebih buruk)'}
      </span>
    </span>
  )
}

export default function DashboardPage() {
  const [weeks, setWeeks] = useState(12)
  const [report, setReport] = useState<WeeklyReport | null>(null)
  const [alerts, setAlerts] = useState<DashboardAlerts | null>(null)
  const [houseList, setHouseList] = useState<House[]>([])
  const [showTable, setShowTable] = useState(false)
  const [retraining, setRetraining] = useState(false)
  const [retrainMessage, setRetrainMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [r, a, h] = await Promise.all([
        api<WeeklyReport>(`/reports/weekly?weeks=${weeks}`),
        api<DashboardAlerts>('/reports/alerts'),
        api<House[]>('/houses'),
      ])
      setReport(r)
      setAlerts(a)
      setHouseList([...h].sort((x, y) => x.name.localeCompare(y.name, 'id', { numeric: true })))
    } catch (err) {
      setError((err as Error).message)
    }
  }, [weeks])

  useEffect(() => {
    load()
  }, [load])

  const houses = houseList.map((h) => h.name)

  async function download(kind: 'csv' | 'pdf') {
    try {
      const blob = await apiBlob(`/reports/weekly.${kind}?weeks=${weeks}`)
      downloadBlob(blob, `laporan-mingguan.${kind}`)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function triggerRetrain() {
    setRetraining(true)
    setRetrainMessage('')
    setError('')
    try {
      const res = await api<{ version: string }>('/models/anomaly/retrain', { method: 'POST' })
      setRetrainMessage(`Model deteksi berhasil dilatih ulang (${res.version}).`)
      await load()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRetraining(false)
    }
  }

  const thisWeek = report?.farm.find((r) => r.week_start === report.weeks.at(-1))
  const lastWeek = report?.farm.find((r) => r.week_start === report.weeks.at(-2))
  const alertItems = alerts
    ? [
        alerts.feed_low && {
          to: '/pemilik/stok',
          text: `Stok pakan menipis${
            alerts.feed_days_left !== null
              ? ` (± ${formatNumber(Math.max(0, alerts.feed_days_left), 1)} hari)`
              : ''
          }`,
        },
        alerts.overdue_vaccinations > 0 && {
          to: '/pemilik/jadwal',
          text: `${alerts.overdue_vaccinations} vaksinasi terlewat`,
        },
        alerts.vaccinations_today > 0 && {
          to: '/pemilik/jadwal',
          text: `${alerts.vaccinations_today} vaksinasi hari ini`,
        },
        alerts.new_health_reports > 0 && {
          to: '/pemilik/kesehatan',
          text: `${alerts.new_health_reports} laporan kesehatan baru`,
        },
        alerts.withheld_eggs > 0 && {
          to: '/pemilik/stok',
          text: `${formatNumber(alerts.withheld_eggs)} telur ditahan (masa henti obat)`,
        },
        alerts.open_conflicts > 0 && {
          to: '/pemilik/konflik',
          text: `${alerts.open_conflicts} data bentrok`,
        },
        ...(alerts.open_anomaly_alerts ?? []).map((al) => ({
          to: `/pemilik/kesehatan/peringatan/${al.id}`,
          text: `Peringatan ${al.house_name} (${formatDate(al.record_date)}): ${al.summary}`,
        })),
        ...(alerts.active_withdrawals ?? []).map((w) => ({
          to: '/pemilik/jadwal',
          text: `Masa henti obat ${w.house_name} (${w.medicine_name}) s/d ${formatDate(w.sellable_from)}`,
        })),
      ].filter((x): x is { to: string; text: string } => Boolean(x))
    : []

  const asidePanel = (
    <>
      <GlassCard
        tone={alertItems.length > 0 ? 'warning' : 'default'}
        stack
        aria-label="Perlu perhatian"
      >
        <div className="row-between">
          <span className="eyebrow">02 · PERLU PERHATIAN</span>
          <Badge tone={alertItems.length > 0 ? 'warn' : 'ok'}>
            {alertItems.length > 0 ? `${alertItems.length} item` : 'Aman'}
          </Badge>
        </div>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {alertItems.length > 0 ? (
            <AlertTriangle size={22} aria-hidden />
          ) : (
            <CheckCircle2 size={22} aria-hidden />
          )}
          <span>Perlu perhatian</span>
        </h2>
        {alertItems.length === 0 ? (
          <p className="muted">Tidak ada peringatan atau kendala mendesak hari ini.</p>
        ) : (
          <ul className="item-list">
            {alertItems.map((item) => (
              <li key={item.text}>
                <Link className="tap-link row--between" style={{ width: '100%' }} to={item.to}>
                  <span>{item.text}</span>
                  <ChevronRight size={18} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      {alerts?.week_weather && (
        <GlassCard stack aria-label="Cuaca minggu ini">
          <span className="eyebrow">03 · CUACA 7 HARI</span>
          <div className="row">
            <CloudSun size={22} aria-hidden />
            <h3>Cuaca minggu ini</h3>
          </div>
          <div>
            Suhu maks rata-rata:{' '}
            <strong className="tabular">
              {alerts.week_weather.avg_temp_max_c != null
                ? `${formatNumber(alerts.week_weather.avg_temp_max_c, 1)}°C`
                : '–'}
            </strong>
          </div>
          <div className="muted">
            Puncak{' '}
            {alerts.week_weather.max_temp_c != null
              ? `${formatNumber(alerts.week_weather.max_temp_c, 1)}°C`
              : '–'}{' '}
            · Hujan {formatNumber(alerts.week_weather.total_rain_mm, 1)} mm (
            {alerts.week_weather.days} hari)
          </div>
        </GlassCard>
      )}

      {alerts?.anomaly_model && (
        <GlassCard stack aria-label="Model deteksi anomali">
          <span className="eyebrow">04 · DETEKSI ANOMALI</span>
          <div className="row">
            <Cpu size={22} aria-hidden />
            <h3>Model UC7</h3>
          </div>
          <div className="stack-sm" style={{ gap: 4 }}>
            <div>
              Versi: <strong>{alerts.anomaly_model.version}</strong>
            </div>
            <div className="muted">
              Terakhir dilatih:{' '}
              {alerts.anomaly_model.trained_at
                ? formatDate(alerts.anomaly_model.trained_at.slice(0, 10))
                : 'Aturan bawaan PRD'}
            </div>
          </div>
          <Button
            variant="secondary"
            fullWidth
            icon={<RefreshCw size={18} aria-hidden />}
            disabled={retraining}
            onClick={triggerRetrain}
          >
            {retraining ? 'Melatih ulang…' : 'Latih ulang model'}
          </Button>
        </GlassCard>
      )}
    </>
  )

  return (
    <div className="stack">
      <GlassCard className="hero-card">
        <div className="stack-sm" style={{ gap: 8 }}>
          <span className="eyebrow">01 · RINGKASAN PETERNAKAN</span>
          <h1>Dashboard</h1>
          <div className="row">
            <Badge tone="neutral">{formatDate(farmDate())}</Badge>
            <span className="muted">
              {thisWeek
                ? `${thisWeek.days} hari tercatat sejak ${formatDate(thisWeek.week_start)}`
                : 'Belum ada catatan minggu ini.'}
            </span>
            {alerts?.week_weather?.avg_temp_max_c != null && (
              <Badge tone="info" icon={<CloudSun size={15} aria-hidden />}>
                {formatNumber(alerts.week_weather.avg_temp_max_c, 1)}°C
              </Badge>
            )}
          </div>
        </div>
        <div className="row">
          <Link className="ui-btn ui-btn--secondary" to="/pemilik/asisten">
            <Sparkles size={18} aria-hidden /> Tanya Asisten
          </Link>
        </div>
      </GlassCard>

      {error && <Banner tone="error">{error}</Banner>}
      {retrainMessage && <Banner tone="success">{retrainMessage}</Banner>}

      <section aria-label="Minggu ini">
        <div className="kpi-grid">
          <StatCard
            label="Produksi telur (HDP)"
            value={thisWeek?.hdp != null ? `${formatNumber(thisWeek.hdp, 1)}%` : '–'}
            meta={
              <TrendMeta
                value={thisWeek?.hdp}
                previous={lastWeek?.hdp}
                unit="%"
                digits={1}
              />
            }
          />
          <StatCard
            label="Efisiensi pakan (FCR)"
            value={thisWeek?.fcr != null ? formatNumber(thisWeek.fcr, 2) : '–'}
            meta={
              <TrendMeta
                value={thisWeek?.fcr}
                previous={lastWeek?.fcr}
                unit=""
                digits={2}
                lowerIsBetter
              />
            }
          />
          <StatCard
            label="Kematian"
            value={
              thisWeek?.mortality_pct != null
                ? `${formatNumber(thisWeek.mortality_pct, 2)}%`
                : '–'
            }
            meta={
              <TrendMeta
                value={thisWeek?.mortality_pct}
                previous={lastWeek?.mortality_pct}
                unit="%"
                digits={2}
                lowerIsBetter
              />
            }
          />
          <StatCard
            label="Telur per hari"
            value={perDay(thisWeek) != null ? formatNumber(perDay(thisWeek)!, 0) : '–'}
            meta={
              <TrendMeta
                value={perDay(thisWeek)}
                previous={perDay(lastWeek)}
                unit=""
                digits={0}
              />
            }
          />
        </div>
      </section>

      <StickyPanel aside={asidePanel}>
        <Card>
          <div className="row row--between">
            <label className="inline-label">
              <span>Periode</span>
              <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                <option value={4}>4 minggu</option>
                <option value={12}>12 minggu</option>
                <option value={26}>26 minggu</option>
              </select>
            </label>
            <div className="row">
              <Button
                variant="secondary"
                icon={<Download size={18} aria-hidden />}
                onClick={() => download('csv')}
              >
                Ekspor CSV
              </Button>
              <Button
                variant="secondary"
                icon={<FileText size={18} aria-hidden />}
                onClick={() => download('pdf')}
              >
                Ekspor PDF
              </Button>
            </div>
          </div>
        </Card>

        {!report && !error ? (
          <Skeleton lines={4} />
        ) : (
          report && (
            <>
              <div className="charts-grid">
                <TrendChart
                  title="HDP per kandang (%)"
                  unit="%"
                  digits={1}
                  houses={houses}
                  data={series(report, 'hdp')}
                />
                <TrendChart
                  title="FCR per kandang"
                  unit=""
                  digits={2}
                  houses={houses}
                  data={series(report, 'fcr')}
                />
              </div>
              <TrendChart
                title="Kematian per kandang (%)"
                unit="%"
                digits={2}
                houses={houses}
                data={series(report, 'mortality_pct')}
              />
              <p className="muted">
                FCR = kg pakan ÷ kg telur (berat telur {report.egg_weight_g} g). Kematian = ayam
                mati ÷ ayam di awal minggu.
              </p>

              {houseList.length > 0 && (
                <section className="stack-sm" aria-labelledby="houses-overview-heading">
                  <span className="eyebrow">05 · KONDISI KANDANG</span>
                  <h2 id="houses-overview-heading">Ringkasan kandang</h2>
                  <div className="cards-grid">
                    {houseList.map((h) => (
                      <Card key={h.id} stack>
                        <div className="row-between">
                          <span className="row" style={{ gap: 8 }}>
                            <Building2 size={18} aria-hidden />
                            <strong>{h.name}</strong>
                          </span>
                          <Badge tone={h.active_flock ? 'ok' : 'neutral'}>
                            {h.active_flock ? 'Aktif' : 'Kosong'}
                          </Badge>
                        </div>
                        <div className="tabular" style={{ fontSize: 22, fontWeight: 800 }}>
                          {h.active_flock
                            ? `${formatNumber(h.active_flock.live_birds)} ekor`
                            : 'Belum ada flock'}
                        </div>
                        <div className="muted">
                          {h.active_flock
                            ? `${h.active_flock.breed}${h.capacity != null ? ` · kapasitas ${formatNumber(h.capacity)}` : ''}`
                            : h.capacity != null
                              ? `Kapasitas ${formatNumber(h.capacity)} ekor`
                              : 'Belum ada flock aktif'}
                        </div>
                        {h.withdrawal_until && (
                          <Badge tone="bad">
                            Masa henti s/d {formatDate(h.withdrawal_until)}
                          </Badge>
                        )}
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              <div>
                <Button
                  variant="secondary"
                  icon={<Table size={20} aria-hidden />}
                  onClick={() => setShowTable((v) => !v)}
                >
                  {showTable ? 'Sembunyikan tabel' : 'Lihat tabel angka'}
                </Button>
              </div>
              {showTable && <ReportTable rows={[...report.farm, ...report.rows]} />}
            </>
          )
        )}
      </StickyPanel>
    </div>
  )
}

function ReportTable({ rows }: { rows: WeeklyRow[] }) {
  const show = (v: number | null, digits: number) => (v === null ? '–' : formatNumber(v, digits))
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel laporan mingguan">
      <table className="data-table">
        <thead>
          <tr>
            <th>Minggu</th>
            <th>Kandang</th>
            <th className="num">Telur</th>
            <th className="num">HDP %</th>
            <th className="num">FCR</th>
            <th className="num">Mati</th>
            <th className="num">Kematian %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.house_name}-${r.week_start}`}>
              <td>{shortDate(r.week_start)}</td>
              <td>{r.house_id ? r.house_name : <strong>{r.house_name}</strong>}</td>
              <td className="num">{formatNumber(r.eggs)}</td>
              <td className="num">{show(r.hdp, 1)}</td>
              <td className="num">{show(r.fcr, 2)}</td>
              <td className="num">{formatNumber(r.dead)}</td>
              <td className="num">{show(r.mortality_pct, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
