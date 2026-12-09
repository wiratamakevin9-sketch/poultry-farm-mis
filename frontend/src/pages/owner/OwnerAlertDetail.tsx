import {
  Activity,
  CheckCircle2,
  Download,
  HeartPulse,
  Mail,
  MessageCircle,
  Plus,
  Save,
  Share2,
  Stethoscope,
  Wheat,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, apiBlob } from '../../api/client'
import type { ConditionsCatalog, OwnerAlert } from '../../api/types'
import {
  Badge,
  Banner,
  Button,
  Card,
  GlassCard,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  StickyPanel,
} from '../../components/ui'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { downloadBlob, emailLink, sharePdf, whatsappLink } from '../../lib/share'
import { STATUS_LABELS } from '../../lib/symptoms'

/** UC9 + UC10: Anomaly alert detail, ranked probable causes, follow-ups, PDF export, and vet outcome feedback loop. */
export default function OwnerAlertDetail() {
  const { id = '' } = useParams()
  const [alert, setAlert] = useState<OwnerAlert | null>(null)
  const [catalog, setCatalog] = useState<ConditionsCatalog | null>(null)
  const [advice, setAdvice] = useState('')
  const [followupAction, setFollowupAction] = useState('')
  const [followupActor, setFollowupActor] = useState('')
  const [outcomeCode, setOutcomeCode] = useState('')
  const [outcomeNote, setOutcomeNote] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      api<OwnerAlert>(`/alerts/${id}`),
      api<ConditionsCatalog>('/conditions'),
    ]).then(
      ([a, c]) => {
        setAlert(a)
        setAdvice(a.vet_advice)
        setOutcomeCode(a.outcome_code ?? '')
        setOutcomeNote(a.outcome_note ?? '')
        setCatalog(c)
      },
      (err) => setMessage({ kind: 'error', text: (err as Error).message }),
    )
  }, [id])

  if (!alert) {
    return message ? <Banner tone="error">{message.text}</Banner> : <Skeleton lines={4} />
  }

  const filename = `peringatan-kesehatan-${alert.house_name.replace(/\s+/g, '-').toLowerCase()}-${alert.record_date}.pdf`
  const summaryText =
    `Peringatan produksi ${alert.house_name} (${formatDate(alert.record_date)}): ${alert.summary}. ` +
    `${alert.disclaimer} PDF terlampir.`

  async function run(action: () => Promise<void>, success: string) {
    setMessage(null)
    setBusy(true)
    try {
      await action()
      setMessage({ kind: 'success', text: success })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function shareAlertPdf() {
    if (!alert) return
    setMessage(null)
    setBusy(true)
    try {
      const res = await sharePdf(await apiBlob(`/alerts/${alert.id}/pdf`), filename, summaryText)
      setMessage({
        kind: 'success',
        text:
          res === 'shared'
            ? 'PDF dibagikan ke dokter hewan.'
            : 'PDF diunduh. Lampirkan file PDF saat mengirim ke dokter hewan.',
      })
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function submitFollowup(e: FormEvent) {
    e.preventDefault()
    if (!alert || !followupAction.trim() || !followupActor.trim()) return
    await run(async () => {
      const next = await api<OwnerAlert>(`/alerts/${alert.id}/followups`, {
        method: 'POST',
        body: JSON.stringify({
          action: followupAction.trim(),
          actor_name: followupActor.trim(),
        }),
      })
      setAlert(next)
      setFollowupAction('')
      setFollowupActor('')
    }, 'Tindak lanjut dicatat.')
  }

  async function submitOutcome(e: FormEvent) {
    e.preventDefault()
    if (!alert || !outcomeCode) return
    await run(async () => {
      const next = await api<OwnerAlert>(`/alerts/${alert.id}/outcome`, {
        method: 'POST',
        body: JSON.stringify({
          outcome_code: outcomeCode,
          outcome_note: outcomeNote.trim(),
          close_alert: true,
        }),
      })
      setAlert(next)
    }, 'Konfirmasi dokter hewan disimpan dan model deteksi (UC7) dilatih ulang.')
  }

  const asidePanel = (
    <>
      <GlassCard stack>
        <span className="eyebrow">KIRIM KE DOKTER HEWAN</span>
        <h2>Bagikan laporan PDF</h2>
        <Button
          fullWidth
          size="lg"
          icon={<Share2 size={20} aria-hidden />}
          onClick={shareAlertPdf}
          disabled={busy}
        >
          Bagikan PDF
        </Button>
        <Button
          variant="secondary"
          fullWidth
          icon={<Download size={20} aria-hidden />}
          disabled={busy}
          onClick={() =>
            run(async () => {
              downloadBlob(await apiBlob(`/alerts/${alert.id}/pdf`), filename)
            }, 'PDF diunduh.')
          }
        >
          Unduh PDF
        </Button>
        <div className="row">
          <a
            className="ui-btn ui-btn--secondary"
            href={whatsappLink(summaryText)}
            target="_blank"
            rel="noreferrer"
            onClick={() =>
              api<OwnerAlert>(`/alerts/${alert.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ forwarded_via: 'WHATSAPP' }),
              })
                .then(setAlert)
                .catch(() => {})
            }
          >
            <MessageCircle size={20} aria-hidden /> WhatsApp
          </a>
          <a
            className="ui-btn ui-btn--secondary"
            href={emailLink(`Peringatan kesehatan ${alert.house_name}`, summaryText)}
            onClick={() =>
              api<OwnerAlert>(`/alerts/${alert.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ forwarded_via: 'EMAIL' }),
              })
                .then(setAlert)
                .catch(() => {})
            }
          >
            <Mail size={20} aria-hidden /> Email
          </a>
        </div>
        <Link className="tap-link" to="/pemilik/jadwal">
          <Stethoscope size={18} aria-hidden /> Catat pengobatan &amp; masa henti obat di Jadwal
        </Link>
      </GlassCard>

      <GlassCard stack>
        <span className="eyebrow">ARAHAN DOKTER HEWAN</span>
        <h2>Saran dokter hewan</h2>
        <textarea
          aria-label="Saran dokter hewan"
          rows={3}
          value={advice}
          onChange={(e) => setAdvice(e.target.value)}
          placeholder="Tulis arahan dari dokter hewan agar pekerja juga mengetahuinya…"
        />
        <Button
          fullWidth
          icon={<Save size={20} aria-hidden />}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const next = await api<OwnerAlert>(`/alerts/${alert.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ vet_advice: advice }),
              })
              setAlert(next)
            }, 'Saran dokter hewan disimpan.')
          }
        >
          Simpan saran dokter hewan
        </Button>
      </GlassCard>

      <GlassCard stack>
        <span className="eyebrow">UMPAN BALIK UC7</span>
        <h2>Konfirmasi hasil dokter hewan</h2>
        <p className="muted">
          Hasil yang dikonfirmasi dokter hewan akan melatih ulang model deteksi (UC7) agar makin
          tepat.
        </p>
        <form className="stack-sm" onSubmit={submitOutcome}>
          <Select
            id="outcome-code"
            label="Penyebab yang dikonfirmasi dokter hewan"
            value={outcomeCode}
            onChange={(e) => setOutcomeCode(e.target.value)}
          >
            <option value="">Pilih hasil…</option>
            <option value="FALSE_ALARM">Bukan masalah (alarm palsu)</option>
            <option value="OTHER">Penyebab lainnya</option>
            {catalog?.conditions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name_id}
              </option>
            ))}
          </Select>
          <label htmlFor="outcome-note">
            <span>Catatan hasil (opsional)</span>
            <textarea
              id="outcome-note"
              rows={2}
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
            />
          </label>
          <Button
            type="submit"
            size="lg"
            fullWidth
            icon={<CheckCircle2 size={20} aria-hidden />}
            disabled={busy || !outcomeCode}
          >
            Simpan hasil &amp; tutup peringatan
          </Button>
        </form>
      </GlassCard>
    </>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC9 · UC10 · PERINGATAN ANOMALI"
        title={`${alert.house_name} · ${formatDate(alert.record_date)}`}
        subtitle={alert.summary}
        backTo="/pemilik/kesehatan"
        badge={
          <Badge tone={alert.severity === 'CRITICAL' ? 'bad' : 'warn'}>
            {STATUS_LABELS[alert.status]}
          </Badge>
        }
      />

      {alert.draft_notice && <Banner tone="warning">{alert.draft_notice}</Banner>}
      {alert.urgent_notice && <Banner tone="error">{alert.urgent_notice}</Banner>}
      <Banner tone="info">{alert.disclaimer}</Banner>
      {message && (
        <Banner tone={message.kind === 'error' ? 'error' : 'success'}>{message.text}</Banner>
      )}

      <StickyPanel aside={asidePanel}>
        <section className="stack-sm">
          <div className="kpi-grid">
            <StatCard
              label="HDP tercatat"
              value={alert.metrics.hdp != null ? `${formatNumber(alert.metrics.hdp, 1)}%` : '–'}
              hint={`Kebiasaan: ${
                alert.metrics.expected_hdp != null
                  ? `${formatNumber(alert.metrics.expected_hdp, 1)}%`
                  : '–'
              }`}
              icon={<Activity size={18} aria-hidden />}
            />
            <StatCard
              label="Pakan / ekor"
              value={
                alert.metrics.feed_per_bird_g != null
                  ? `${formatNumber(alert.metrics.feed_per_bird_g, 1)} g`
                  : '–'
              }
              hint={`Kebiasaan: ${
                alert.metrics.expected_feed_g != null
                  ? `${formatNumber(alert.metrics.expected_feed_g, 1)} g`
                  : '–'
              }`}
              icon={<Wheat size={18} aria-hidden />}
            />
            <StatCard
              label="Ayam mati"
              value={`${formatNumber(alert.metrics.dead)} ekor`}
              hint={`Rata-rata 7 hari: ${formatNumber(alert.metrics.deaths_7d_avg ?? 0, 1)}`}
              icon={<HeartPulse size={18} aria-hidden />}
            />
          </div>
          <div className="muted">Model: {alert.model_version}</div>
        </section>

        <Card stack>
          <h2>{alert.heading}</h2>
          {alert.ranked_causes.length === 0 ? (
            <p className="muted">Belum ada kemungkinan penyebab yang cocok.</p>
          ) : (
            alert.ranked_causes.map((c, idx) => (
              <div
                key={c.code}
                className="stack-sm"
                style={{
                  borderTop: idx > 0 ? '1px solid var(--border-subtle)' : undefined,
                  paddingTop: idx > 0 ? 16 : 0,
                }}
              >
                <div className="row--between">
                  <strong>
                    {idx + 1}. {c.name_id}
                  </strong>
                  <Badge tone={c.category === 'NON_DISEASE' ? 'info' : 'warn'}>
                    Skor relatif {c.relative_score}%
                  </Badge>
                </div>
                <div className="muted">Tanda cocok: {c.matched_signs.join(', ')}</div>
                <div>{c.summary_id}</div>
              </div>
            ))
          )}
        </Card>

        <Card stack>
          <h2>Catatan tindak lanjut</h2>
          <form className="stack-sm" onSubmit={submitFollowup}>
            <div className="grid-2">
              <label htmlFor="fu-action">
                <span>Tindakan yang dilakukan</span>
                <input
                  id="fu-action"
                  value={followupAction}
                  onChange={(e) => setFollowupAction(e.target.value)}
                  placeholder="Contoh: cek kipas ventilasi dan ganti air minum"
                  required
                />
              </label>
              <label htmlFor="fu-actor">
                <span>Dilakukan oleh</span>
                <input
                  id="fu-actor"
                  value={followupActor}
                  onChange={(e) => setFollowupActor(e.target.value)}
                  placeholder="Nama pekerja atau pemilik"
                  required
                />
              </label>
            </div>
            <Button
              type="submit"
              variant="secondary"
              icon={<Plus size={20} aria-hidden />}
              disabled={busy}
            >
              Tambah tindak lanjut
            </Button>
          </form>
          {(alert.followups ?? []).map((f) => (
            <div
              key={f.id}
              style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}
            >
              <strong>{f.action}</strong>
              <div className="muted">
                {f.actor_name} · {formatDateTime(f.performed_at)}
              </div>
            </div>
          ))}
        </Card>
      </StickyPanel>
    </div>
  )
}
