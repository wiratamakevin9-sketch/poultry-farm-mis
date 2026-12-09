import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, CheckCircle2, CloudSun, Save } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import type { DailyWeather, FeedBatch } from '../../api/types'
import NumberField from '../../components/NumberField'
import {
  Badge,
  Banner,
  Button,
  Card,
  GlassCard,
  PageHeader,
  Select,
  Skeleton,
  Stepper,
  StickyPanel,
} from '../../components/ui'
import { getMeta, type LocalAlert, type LocalRecord, type RecordValues, type TrayCategory } from '../../db/db'
import { addPhoto, removePhoto, trayPhotos } from '../../db/photos'
import { findRecord, liveBirdsAtStart, saveRecord } from '../../db/records'
import {
  evaluateAnomaly,
  summarizeChangesId,
  type AnomalyModel,
} from '../../lib/anomaly'
import { rankProbableCauses, type RankResult } from '../../lib/diseaseRanker'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate, formatNumber } from '../../lib/format'
import { feedPerBirdGrams, hdp } from '../../lib/indicators'
import { parseDecimal, validateRecord, type RecordForm as Form } from '../../lib/validation'
import { useWorker } from '../../sync/WorkerContext'
import TrayPhotos, { type NewTrayPhoto } from './TrayPhotos'

const STEPS = ['Telur', 'Pakan & air', 'Ayam']

const EMPTY: Form = {
  eggs_good: '',
  eggs_cracked: '',
  eggs_rejected: '',
  eggs_dirty: '',
  feed_kg: '',
  water_liters: '',
  dead: '',
  culled: '',
  notes: '',
}

function toForm(record: LocalRecord): Form {
  const decimal = (n: number) => String(n).replace('.', ',')
  return {
    eggs_good: String(record.eggs_good),
    eggs_cracked: String(record.eggs_cracked),
    eggs_rejected: String(record.eggs_rejected),
    eggs_dirty: String(record.eggs_dirty ?? 0),
    feed_kg: decimal(record.feed_kg),
    water_liters: record.water_liters === null ? '' : decimal(record.water_liters),
    dead: String(record.dead),
    culled: String(record.culled),
    notes: record.notes,
  }
}

function count(text: string): number {
  return /^\d+$/.test(text.trim()) ? Number(text) : 0
}

/** Eggs on a tray photo as counted by the worker: the training label for Iteration 3. */
function trayLabel(category: TrayCategory, values: RecordValues, remainder: number | null) {
  if (category === 'CRACKED') return values.eggs_cracked
  if (category === 'DIRTY') return values.eggs_dirty
  return remainder
}

interface RecordPrefill {
  source: 'NOTEBOOK' | 'VOICE'
  sourceId: string
  eggs_good?: number | null
  eggs_cracked?: number | null
  eggs_dirty?: number | null
  eggs_rejected?: number | null
  feed_kg?: number | null
  dead?: number | null
  culled?: number | null
  notes?: string
}

export default function RecordForm() {
  const { houseId = '', date = '' } = useParams()
  const { db, user, sync } = useWorker()
  const navigate = useNavigate()
  const location = useLocation()
  const prefill = (location.state as { prefill?: RecordPrefill } | null)?.prefill ?? null

  const house = useLiveQuery(() => db.houses.get(houseId), [db, houseId])
  const existing = useLiveQuery(
    async () => (await findRecord(db, houseId, date)) ?? null,
    [db, houseId, date],
  )
  const flock = house?.active_flock ?? null
  const liveBirds = useLiveQuery(
    () => (flock ? liveBirdsAtStart(db, flock.id, flock.initial_bird_count, date) : 0),
    [db, flock?.id, date],
  )

  const [step, setStep] = useState(0)
  const [form, setForm] = useState<Form>(EMPTY)
  const [loadedId, setLoadedId] = useState<string | null | undefined>(undefined)
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [savedAlert, setSavedAlert] = useState<LocalAlert | null>(null)
  const [savedRanking, setSavedRanking] = useState<RankResult | null>(null)
  const [trays, setTrays] = useState('')
  const [remainder, setRemainder] = useState('')
  const [feedBatchId, setFeedBatchId] = useState<string>('')
  const [newPhotos, setNewPhotos] = useState<NewTrayPhoto[]>([])
  const eggsPerTray = useLiveQuery(() => getMeta(db, 'eggs_per_tray', 30), [db], 30)
  const feedBatches = useLiveQuery(() => getMeta<FeedBatch[]>(db, 'feed_batches', []), [db], [])
  const weatherList = useLiveQuery(() => getMeta<DailyWeather[]>(db, 'weather', []), [db])
  const savedPhotos = useLiveQuery(() => trayPhotos(db, houseId, date), [db, houseId, date], [])

  useEffect(() => {
    if (existing === undefined || loadedId !== undefined) return
    setLoadedId(existing?.id ?? null)
    if (existing) {
      setForm(toForm(existing))
      setFeedBatchId(existing.feed_batch_id ?? '')
    } else if (prefill) {
      const dec = (n: number | null | undefined) =>
        n == null ? '' : String(n).replace('.', ',')
      const intStr = (n: number | null | undefined) => (n == null ? '' : String(n))
      setForm({
        ...EMPTY,
        eggs_good: intStr(prefill.eggs_good),
        eggs_cracked: intStr(prefill.eggs_cracked),
        eggs_dirty: intStr(prefill.eggs_dirty),
        eggs_rejected: intStr(prefill.eggs_rejected),
        feed_kg: dec(prefill.feed_kg),
        dead: intStr(prefill.dead),
        culled: intStr(prefill.culled),
        notes: prefill.notes ?? '',
      })
    }
  }, [existing, loadedId, prefill])

  // Default to the oldest batch with stock (FIFO) when creating a new record offline.
  useEffect(() => {
    if (loadedId === null && feedBatchId === '' && feedBatches.length > 0) {
      setFeedBatchId(feedBatches[0].id)
    }
  }, [loadedId, feedBatchId, feedBatches])

  if (
    house === undefined ||
    existing === undefined ||
    liveBirds === undefined ||
    weatherList === undefined
  ) {
    return <Skeleton lines={4} />
  }
  if (!house || !flock) {
    return (
      <Banner tone="error">
        Kandang tidak ditemukan atau belum punya flock aktif.{' '}
        <Link className="tap-link" to="/">
          Kembali ke Beranda
        </Link>
      </Banner>
    )
  }

  const today = farmDate()
  const backUrl = date === today ? '/' : '/?tanggal=kemarin'

  if (done) {
    return (
      <Card className="success-screen">
        <div className="success-screen__icon">
          <CheckCircle2 size={44} aria-hidden />
        </div>
        <h1 style={{ margin: 0 }}>Data {house.name} tersimpan!</h1>
        <p style={{ margin: 0 }}>
          Tersimpan di HP. Akan dikirim saat ada sinyal.
        </p>
        {savedAlert && (
          <div className="stack-sm" style={{ width: '100%', textAlign: 'left' }}>
            <Banner tone={savedAlert.severity === 'CRITICAL' ? 'error' : 'warning'}>
              <strong>Peringatan produksi ({savedAlert.severity === 'CRITICAL' ? 'Tinggi' : 'Perlu cek'}):</strong>{' '}
              {savedAlert.summary}
            </Banner>
            {savedRanking?.urgent_notice && (
              <Banner tone="error">{savedRanking.urgent_notice}</Banner>
            )}
            {savedRanking?.draft_notice && (
              <Banner tone="warning">{savedRanking.draft_notice}</Banner>
            )}
            {savedRanking && savedRanking.causes.length > 0 && (
              <Card stack>
                <strong>{savedRanking.heading}</strong>
                {savedRanking.causes.slice(0, 3).map((c, idx) => (
                  <div key={c.code}>
                    {idx + 1}. <strong>{c.name_id}</strong> ({c.relative_score}%)
                    <div className="muted" style={{ fontSize: 'var(--text-sm)' }}>
                      Tanda cocok: {c.matched_signs.join(', ')}
                    </div>
                  </div>
                ))}
                <div className="muted" style={{ fontWeight: 700 }}>
                  {savedRanking.disclaimer}
                </div>
              </Card>
            )}
          </div>
        )}
        <Button size="lg" fullWidth onClick={() => navigate(backUrl, { state: { saved: house.name } })}>
          Kembali ke Beranda
        </Button>
      </Card>
    )
  }

  const { errors, values } = validateRecord(form, liveBirds, date, today)
  const show = (field: keyof Form) => (submitted || touched[field] ? errors[field] : undefined)
  const totalEggs =
    count(form.eggs_good) +
    count(form.eggs_cracked) +
    count(form.eggs_rejected) +
    count(form.eggs_dirty)
  const feed = parseDecimal(form.feed_kg) ?? 0
  const inConflict = existing?.sync_status === 'conflict'

  function update(field: keyof Form) {
    return (value: string) => setForm((f) => ({ ...f, [field]: value }))
  }

  function blur(field: keyof Form) {
    return () => setTouched((t) => ({ ...t, [field]: true }))
  }

  const usingTrays = trays.trim() !== '' || remainder.trim() !== ''
  const remainderError =
    count(remainder) >= eggsPerTray ? `Sisa harus kurang dari ${eggsPerTray} butir.` : undefined

  function updateTrays(nextTrays: string, nextRemainder: string) {
    setTrays(nextTrays)
    setRemainder(nextRemainder)
    if (nextTrays.trim() === '' && nextRemainder.trim() === '') return
    const good = count(nextTrays) * eggsPerTray + count(nextRemainder)
    setForm((f) => ({ ...f, eggs_good: String(good) }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (!values || !house || !flock || remainderError) {
      if (errors.eggs_good || errors.eggs_cracked || errors.eggs_dirty || errors.eggs_rejected || remainderError) {
        setStep(0)
      } else if (errors.feed_kg || errors.water_liters) {
        setStep(1)
      }
      return
    }
    setSaving(true)
    const remainderLabel = usingTrays ? count(remainder) : null
    try {
      let savedRec!: LocalRecord
      await db.transaction('rw', db.records, db.outbox, db.photos, async () => {
        savedRec = await saveRecord(db, {
          id: existing?.id,
          house_id: house.id,
          flock_id: flock.id,
          record_date: date,
          values: { ...values, feed_batch_id: feedBatchId || null },
          user_id: user.id,
        })
        for (const { category, photo } of newPhotos) {
          await addPhoto(db, {
            kind: 'TRAY',
            house_id: house.id,
            record_date: date,
            tray_category: category,
            label_count: trayLabel(category, values, remainderLabel),
            ...photo,
          })
        }
        for (const photo of savedPhotos) {
          if (photo.status !== 'pending' || !photo.tray_category) continue
          const label = trayLabel(photo.tray_category, values, remainderLabel)
          if (label !== null) await db.photos.update(photo.id, { label_count: label })
        }
      })

      // UC8: Evaluate anomaly offline immediately using local 7-day history & downloaded JSON model.
      const sinceDate = addDays(date, -7)
      const prevRecords = (
        await db.records
          .filter(
            (r) =>
              r.house_id === house.id &&
              r.flock_id === flock.id &&
              r.record_date >= sinceDate &&
              r.record_date < date,
          )
          .toArray()
      ).sort((a, b) => a.record_date.localeCompare(b.record_date))

      const historyPoints = await Promise.all(
        prevRecords.map(async (r) => {
          const birds = await liveBirdsAtStart(db, flock.id, flock.initial_bird_count, r.record_date)
          const eggs = r.eggs_good + r.eggs_cracked + (r.eggs_dirty ?? 0) + r.eggs_rejected
          return {
            hdp: birds > 0 ? (eggs / birds) * 100 : 0,
            feed_per_bird_g: birds > 0 ? (r.feed_kg * 1000) / birds : 0,
            dead: r.dead,
          }
        }),
      )

      const curEggs =
        values.eggs_good + values.eggs_cracked + values.eggs_dirty + values.eggs_rejected
      const birdsNow = liveBirds ?? 0
      const dayWeather = (weatherList ?? []).find((w) => w.weather_date === date)
      const model = await getMeta<AnomalyModel | null>(db, 'anomaly_model', null)
      const anomaly = evaluateAnomaly(
        {
          house_id: house.id,
          hdp: birdsNow > 0 ? (curEggs / birdsNow) * 100 : 0,
          feed_per_bird_g: birdsNow > 0 ? (values.feed_kg * 1000) / birdsNow : 0,
          dead: values.dead,
          live_birds: birdsNow,
          temp_max_c: dayWeather?.temp_max_c ?? null,
        },
        historyPoints,
        model,
      )

      if (anomaly.triggered && anomaly.severity !== 'NONE') {
        const localAlert: LocalAlert = {
          record_id: savedRec.id,
          house_id: house.id,
          record_date: date,
          severity: anomaly.severity,
          status: 'NEW',
          summary: summarizeChangesId(anomaly),
          score: anomaly.score,
          changes: anomaly.changes,
          model_version: anomaly.model_version,
          source: 'local',
        }
        await db.alerts.put(localAlert)
        setSavedAlert(localAlert)
        // UC9: Rank probable causes offline using local symptoms + alert changes + weather.
        const recentObs = await db.observations
          .filter((o) => o.house_id === house.id && o.observed_at >= `${sinceDate}T00:00:00`)
          .toArray()
        const symCodes = Array.from(new Set(recentObs.flatMap((o) => o.symptoms)))
        setSavedRanking(
          rankProbableCauses({
            changes: anomaly.changes,
            symptoms: symCodes,
            dead: values.dead,
            temp_max_c: dayWeather?.temp_max_c ?? null,
          }),
        )
      } else {
        await db.alerts.delete(savedRec.id)
        setSavedAlert(null)
        setSavedRanking(null)
      }

      if (prefill?.source === 'NOTEBOOK') {
        await db.notebookUploads.update(prefill.sourceId, { status: 'confirmed' })
        api(`/notebook/drafts/${prefill.sourceId}/confirm`, { method: 'POST' }).catch(() => {})
      } else if (prefill?.source === 'VOICE') {
        await db.voiceNotes.update(prefill.sourceId, {
          status: 'applied',
          applied_target: 'DAILY_RECORD',
        })
        api(`/voice-notes/${prefill.sourceId}/apply`, {
          method: 'POST',
          body: JSON.stringify({ target: 'DAILY_RECORD' }),
        }).catch(() => {})
      }
      sync.sync()
      setDone(true)
    } finally {
      setSaving(false)
    }
  }

  const dayWeather = weatherList.find((w) => w.weather_date === date)

  const liveSummaryAside = (
    <GlassCard stack aria-label="Pratinjau">
      <span className="eyebrow">RINGKASAN LANGSUNG</span>
      <h2>Pratinjau harian</h2>
      <div className="preview">
        <div>
          <span className="muted">Produksi (HDP)</span>
          <strong data-testid="preview-hdp">{formatNumber(hdp(totalEggs, liveBirds), 1)}%</strong>
        </div>
        <div>
          <span className="muted">Pakan/ekor</span>
          <strong data-testid="preview-feed">
            {formatNumber(feedPerBirdGrams(feed, liveBirds), 1)} g
          </strong>
        </div>
        <div>
          <span className="muted">Total telur</span>
          <strong>{formatNumber(totalEggs)}</strong>
        </div>
      </div>
      <div className="stack-sm">
        <div className="row-between">
          <span className="muted">Tanggal</span>
          <strong>{formatDate(date)}</strong>
        </div>
        <div className="row-between">
          <span className="muted">Ayam hidup awal</span>
          <strong className="tabular">{formatNumber(liveBirds)} ekor</strong>
        </div>
        {dayWeather && (
          <div className="stack-sm" style={{ gap: 4 }}>
            <span className="muted">Cuaca {formatDate(date)}</span>
            <Badge tone="info" icon={<CloudSun size={15} aria-hidden />}>
              {[
                dayWeather.temp_min_c != null && dayWeather.temp_max_c != null
                  ? `${formatNumber(dayWeather.temp_min_c, 0)}–${formatNumber(dayWeather.temp_max_c, 0)}°C`
                  : '–',
                dayWeather.humidity_pct != null
                  ? `lembap ${formatNumber(dayWeather.humidity_pct, 0)}%`
                  : null,
                dayWeather.rain_mm != null
                  ? `hujan ${formatNumber(dayWeather.rain_mm, 1)} mm`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Badge>
          </div>
        )}
      </div>
    </GlassCard>
  )

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <PageHeader
        eyebrow="CATAT HARIAN · 3 LANGKAH"
        title={house.name}
        backTo={backUrl}
        subtitle={
          <>
            {formatDate(date)} · {existing ? 'Ubah data' : 'Data baru'} · Ayam hidup awal hari:{' '}
            <strong>{formatNumber(liveBirds)} ekor</strong>
          </>
        }
      />

      {prefill && (
        <Banner tone="warning">
          Isian otomatis dari{' '}
          {prefill.source === 'NOTEBOOK' ? 'foto buku catatan' : 'catatan suara'}. Periksa setiap
          angka dengan teliti sebelum menekan Simpan.
        </Banner>
      )}
      {errors.record_date && <Banner tone="error">{errors.record_date}</Banner>}
      {inConflict && (
        <Banner tone="warning">
          Data ini bentrok dengan data pekerja lain.{' '}
          <Link className="tap-link" to="/konflik">
            Selesaikan dulu
          </Link>{' '}
          sebelum mengubahnya.
        </Banner>
      )}
      {existing?.sync_status === 'rejected' && existing.errors && (
        <Banner tone="error">
          Server menolak data ini: {Object.values(existing.errors).join(' ')} Perbaiki lalu simpan
          lagi.
        </Banner>
      )}

      <StickyPanel aside={liveSummaryAside}>
        <Stepper steps={STEPS} current={step} onSelect={setStep} />

      {step === 0 && (
        <>
          <Card stack>
            <h2>1. Telur (butir)</h2>
            <div className="grid-2">
              <NumberField
                id="trays"
                label="Tray penuh"
                value={trays}
                optional
                onChange={(v) => updateTrays(v, remainder)}
              />
              <NumberField
                id="remainder"
                label="Sisa butir"
                value={remainder}
                optional
                onChange={(v) => updateTrays(trays, v)}
                error={remainderError}
              />
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Isi tray penuh dan sisa untuk menghitung telur bagus otomatis ({eggsPerTray} butir
              per tray), atau ketik langsung di bawah.
            </p>
            <NumberField
              id="eggs_good"
              label="Telur bagus"
              value={form.eggs_good}
              onChange={update('eggs_good')}
              onBlur={blur('eggs_good')}
              error={show('eggs_good')}
            />
            <div className="grid-2">
              <NumberField
                id="eggs_cracked"
                label="Telur retak"
                value={form.eggs_cracked}
                onChange={update('eggs_cracked')}
                onBlur={blur('eggs_cracked')}
                error={show('eggs_cracked')}
              />
              <NumberField
                id="eggs_dirty"
                label="Telur kotor"
                value={form.eggs_dirty}
                onChange={update('eggs_dirty')}
                onBlur={blur('eggs_dirty')}
                error={show('eggs_dirty')}
              />
              <NumberField
                id="eggs_rejected"
                label="Telur afkir"
                value={form.eggs_rejected}
                onChange={update('eggs_rejected')}
                onBlur={blur('eggs_rejected')}
                error={show('eggs_rejected')}
              />
            </div>
          </Card>

          <TrayPhotos
            saved={savedPhotos}
            added={newPhotos}
            onAdd={(category, photo) =>
              setNewPhotos((list) => [...list, { key: crypto.randomUUID(), category, photo }])
            }
            onRemoveAdded={(key) => setNewPhotos((list) => list.filter((p) => p.key !== key))}
            onRemoveSaved={(id) => removePhoto(db, id)}
            disabled={inConflict || !!errors.record_date}
          />
        </>
      )}

      {step === 1 && (
        <Card stack>
          <h2>2. Pakan &amp; air</h2>
          {feedBatches.length > 0 && (
            <Select
              id="feed_batch_id"
              label="Batch pakan"
              hint="Otomatis memilih batch paling lama (FIFO). Bisa diganti jika memakai batch lain."
              value={feedBatchId}
              onChange={(e) => setFeedBatchId(e.target.value)}
            >
              <option value="">Otomatis (FIFO)</option>
              {feedBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.feed_type}
                  {b.batch_code ? ` (${b.batch_code})` : ''} · sisa {formatNumber(Number(b.remaining_kg), 1)} kg
                </option>
              ))}
            </Select>
          )}
          <NumberField
            id="feed_kg"
            label="Pakan"
            unit="kg"
            decimal
            value={form.feed_kg}
            onChange={update('feed_kg')}
            onBlur={blur('feed_kg')}
            error={show('feed_kg')}
          />
          <NumberField
            id="water_liters"
            label="Air minum"
            unit="liter"
            decimal
            optional
            value={form.water_liters}
            onChange={update('water_liters')}
            onBlur={blur('water_liters')}
            error={show('water_liters')}
          />
        </Card>
      )}

      {step === 2 && (
        <Card stack>
          <h2>3. Ayam &amp; catatan</h2>
          <div className="grid-2">
            <NumberField
              id="dead"
              label="Ayam mati"
              stepper
              value={form.dead}
              onChange={update('dead')}
              onBlur={blur('dead')}
              error={show('dead')}
            />
            <NumberField
              id="culled"
              label="Ayam afkir"
              stepper
              value={form.culled}
              onChange={update('culled')}
              onBlur={blur('culled')}
              error={show('culled')}
            />
          </div>
          <label htmlFor="notes">
            <span>
              Catatan <span className="muted">– opsional</span>
            </span>
            <textarea
              id="notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => update('notes')(e.target.value)}
            />
          </label>
        </Card>
      )}

      {submitted && !values && (
        <Banner tone="error">
          Ada isian yang perlu diperbaiki. Periksa tulisan merah di atas.
        </Banner>
      )}

      <div className="sticky-actions">
        {step < 2 ? (
          <div className="row" style={{ width: '100%' }}>
            {step > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                icon={<ArrowLeft size={20} aria-hidden />}
                onClick={() => setStep((s) => s - 1)}
              >
                Sebelumnya
              </Button>
            )}
            <Button
              type="button"
              size="lg"
              style={{ flex: 1 }}
              icon={<ArrowRight size={20} aria-hidden />}
              onClick={() => setStep((s) => s + 1)}
            >
              {step === 0 ? 'Lanjut ke Pakan' : 'Lanjut ke Ayam'}
            </Button>
          </div>
        ) : (
          <div className="stack stack--tight" style={{ width: '100%' }}>
            <Button
              type="submit"
              size="lg"
              fullWidth
              icon={<Save size={22} aria-hidden />}
              disabled={saving || inConflict || !!errors.record_date}
            >
              {saving ? 'Menyimpan…' : 'Simpan'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              icon={<ArrowLeft size={20} aria-hidden />}
              onClick={() => setStep(1)}
            >
              Kembali ke Pakan
            </Button>
          </div>
        )}
      </div>
      </StickyPanel>
    </form>
  )
}
