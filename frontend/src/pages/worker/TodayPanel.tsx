import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Pill, Syringe } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, GlassCard } from '../../components/ui'
import { getMeta, type LocalVaccination } from '../../db/db'
import { addDays, farmDate } from '../../lib/farmDate'
import { formatDate } from '../../lib/format'
import { VACCINE_METHODS, type VaccineMethod } from '../../lib/labels'
import type { TodayTreatment } from '../../sync/engine'
import { useWorker } from '../../sync/WorkerContext'

function VaccinationItem({ item }: { item: LocalVaccination }) {
  const { db, sync } = useWorker()
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState('')
  const today = farmDate()

  async function confirm() {
    await db.vaccinations.update(item.id, {
      confirm_status: 'pending',
      confirmed_at: new Date().toISOString(),
      confirm_note: note.trim(),
      errors: undefined,
    })
    setConfirming(false)
    sync.sync()
  }

  const method = VACCINE_METHODS[item.method as VaccineMethod] ?? item.method
  return (
    <li className="stack stack--tight">
      <div className="row--between">
        <strong>
          {item.house_name} · {item.vaccine_name}
        </strong>
        {item.status === 'DONE' ? (
          <Badge tone="ok">Sudah dilakukan</Badge>
        ) : item.confirm_status === 'pending' ? (
          <Badge tone="warn">Dikonfirmasi, menunggu dikirim</Badge>
        ) : item.scheduled_date < today ? (
          <Badge tone="bad">Terlewat {formatDate(item.scheduled_date)}</Badge>
        ) : null}
      </div>
      <span className="muted">
        {method}
        {item.notes && ` · ${item.notes}`}
        {item.status === 'DONE' && item.done_by_name && ` · oleh ${item.done_by_name}`}
      </span>
      {item.confirm_status === 'rejected' && item.errors && (
        <span className="field-error" role="alert">
          {Object.values(item.errors).join(' ')}
        </span>
      )}
      {item.status !== 'DONE' &&
        item.confirm_status !== 'pending' &&
        (confirming ? (
          <div className="stack stack--tight">
            <label>
              <span>
                Catatan <span className="muted">– opsional</span>
              </span>
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="row">
              <Button icon={<Check size={20} aria-hidden />} onClick={confirm}>
                Ya, sudah divaksin
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Batal
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="lg"
            icon={<Check size={20} aria-hidden />}
            onClick={() => setConfirming(true)}
            style={{ alignSelf: 'flex-start' }}
          >
            Konfirmasi
          </Button>
        ))}
    </li>
  )
}

/** "Hari ini": medicine to give, vaccinations due today or missed, tomorrow's for planning. */
export default function TodayPanel() {
  const { db } = useWorker()
  const today = farmDate()
  const tomorrow = addDays(today, 1)
  const items = useLiveQuery(() => db.vaccinations.orderBy('scheduled_date').toArray(), [db], [])
  const medicines = useLiveQuery(
    () => getMeta<TodayTreatment[]>(db, 'treatments_today', []),
    [db],
    [],
  )

  const due = items.filter(
    (v) =>
      (v.scheduled_date <= today && v.status !== 'DONE') ||
      (v.scheduled_date === today && v.status === 'DONE'),
  )
  const upcoming = items.filter((v) => v.scheduled_date === tomorrow)
  if (due.length === 0 && upcoming.length === 0 && medicines.length === 0) return null

  return (
    <GlassCard stack aria-labelledby="today-title">
      <span className="eyebrow">TUGAS KANDANG</span>
      <h2 id="today-title">Hari ini</h2>
      {medicines.length > 0 && (
        <>
          <div className="row">
            <Pill size={20} aria-hidden />
            <strong>Pemberian obat</strong>
          </div>
          <ul className="item-list">
            {medicines.map((t) => (
              <li key={t.id} className="stack stack--tight">
                <strong>
                  {t.house_name} · {t.medicine_name}
                </strong>
                <span className="muted">
                  {t.dose ? `${t.dose} · ` : ''}sampai {formatDate(t.end_date)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {due.length > 0 && (
        <>
          <div className="row">
            <Syringe size={20} aria-hidden />
            <strong>Vaksinasi</strong>
          </div>
          <ul className="item-list">
            {due.map((item) => (
              <VaccinationItem key={item.id} item={item} />
            ))}
          </ul>
        </>
      )}
      {upcoming.length > 0 && (
        <p className="muted">
          Besok: {upcoming.map((v) => `${v.vaccine_name} (${v.house_name})`).join(', ')}
        </p>
      )}
    </GlassCard>
  )
}
