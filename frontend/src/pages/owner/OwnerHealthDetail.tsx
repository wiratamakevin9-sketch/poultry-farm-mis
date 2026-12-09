import { CheckCircle2, Download, Mail, MessageCircle, Save, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, apiBlob } from '../../api/client'
import type { OwnerObservation } from '../../api/types'
import AuthImage from '../../components/AuthImage'
import {
  Badge,
  Banner,
  Button,
  Card,
  GlassCard,
  PageHeader,
  Skeleton,
  StickyPanel,
} from '../../components/ui'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import { downloadBlob, emailLink, sharePdf, whatsappLink } from '../../lib/share'
import { STATUS_LABELS, SYMPTOMS } from '../../lib/symptoms'
import { HEALTH_COUNT_CHANGED } from './useNewHealthCount'

const CHANNELS = { WHATSAPP: 'WhatsApp', EMAIL: 'Email', OTHER: 'Lainnya' } as const

export default function OwnerHealthDetail() {
  const { id = '' } = useParams()
  const [observation, setObservation] = useState<OwnerObservation | null>(null)
  const [advice, setAdvice] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<OwnerObservation>(`/health-observations/${id}`).then(
      (o) => {
        setObservation(o)
        setAdvice(o.vet_advice)
        window.dispatchEvent(new Event(HEALTH_COUNT_CHANGED))
      },
      (err) => setMessage({ kind: 'error', text: (err as Error).message }),
    )
  }, [id])

  if (!observation) {
    return message ? <Banner tone="error">{message.text}</Banner> : <Skeleton lines={4} />
  }
  const o = observation
  const day = formatDate(o.observed_at.slice(0, 10))
  const filename = `laporan-kesehatan-${o.house_name.replace(/\s+/g, '-').toLowerCase()}.pdf`
  const summary =
    `Laporan kesehatan ayam ${o.house_name}, ${formatDateTime(o.observed_at)} WITA. ` +
    'Mohon saran dokter hewan. PDF terlampir.'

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

  async function share() {
    setMessage(null)
    setBusy(true)
    try {
      const result = await sharePdf(
        await apiBlob(`/health-observations/${o.id}/pdf`),
        filename,
        summary,
      )
      if (result === 'shared') {
        setMessage({
          kind: 'success',
          text: 'PDF dibagikan. Tandai lewat apa PDF dikirim di bawah.',
        })
      } else if (result === 'downloaded') {
        setMessage({
          kind: 'success',
          text: 'PDF diunduh. Kirim lewat WhatsApp Web atau email, lalu lampirkan file PDF-nya.',
        })
      }
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const update = (body: object, success: string) =>
    run(async () => {
      const next = await api<OwnerObservation>(`/health-observations/${o.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
      setObservation(next)
    }, success)

  const forwarded = (via: keyof typeof CHANNELS) =>
    run(async () => {
      const next = await api<OwnerObservation>(`/health-observations/${o.id}/forward`, {
        method: 'POST',
        body: JSON.stringify({ via }),
      })
      setObservation(next)
    }, `Ditandai sudah dikirim ke dokter hewan lewat ${CHANNELS[via]}.`)

  const actionAside = (
    <>
      <GlassCard stack>
        <span className="eyebrow">TERUSKAN KE DOKTER HEWAN</span>
        <h2>Kirim laporan PDF</h2>
        <Button
          size="lg"
          fullWidth
          icon={<Share2 size={20} aria-hidden />}
          disabled={busy}
          onClick={share}
        >
          Bagikan PDF (WhatsApp / Email)
        </Button>
        <Button
          variant="secondary"
          fullWidth
          icon={<Download size={20} aria-hidden />}
          disabled={busy}
          onClick={() =>
            run(
              async () =>
                downloadBlob(await apiBlob(`/health-observations/${o.id}/pdf`), filename),
              'PDF diunduh.',
            )
          }
        >
          Unduh PDF
        </Button>
        <div className="row">
          <a
            className="ui-btn ui-btn--secondary"
            href={whatsappLink(summary)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={18} aria-hidden />
            <span>Buka WhatsApp Web</span>
          </a>
          <a
            className="ui-btn ui-btn--secondary"
            href={emailLink(`Laporan kesehatan ayam ${o.house_name}`, summary)}
          >
            <Mail size={18} aria-hidden />
            <span>Tulis email</span>
          </a>
        </div>
        <p className="muted">
          Di HP, “Bagikan PDF” langsung membuka WhatsApp atau email dengan PDF terlampir. Di
          komputer, unduh PDF lalu lampirkan di WhatsApp Web atau email.
        </p>
        <div className="stack stack--tight">
          <strong>Sudah dikirim lewat:</strong>
          <div className="row">
            {(Object.keys(CHANNELS) as (keyof typeof CHANNELS)[]).map((via) => (
              <Button key={via} variant="secondary" disabled={busy} onClick={() => forwarded(via)}>
                {CHANNELS[via]}
              </Button>
            ))}
          </div>
          {o.forwarded_at && (
            <p className="muted">
              Dikirim {formatDateTime(o.forwarded_at)} lewat {CHANNELS[o.forwarded_via ?? 'OTHER']}.
            </p>
          )}
        </div>
      </GlassCard>

      <GlassCard stack>
        <span className="eyebrow">TINDAK LANJUT</span>
        <label htmlFor="advice">
          Saran dokter hewan
          <textarea
            id="advice"
            rows={3}
            maxLength={2000}
            value={advice}
            onChange={(e) => setAdvice(e.target.value)}
            placeholder="Tulis saran dokter hewan agar pekerja bisa membacanya"
          />
        </label>
        <Button
          variant="secondary"
          fullWidth
          icon={<Save size={20} aria-hidden />}
          disabled={busy}
          onClick={() => update({ vet_advice: advice }, 'Saran dokter hewan disimpan.')}
        >
          Simpan saran
        </Button>
        {o.status === 'CLOSED' ? (
          <Button
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() => update({ status: 'SEEN' }, 'Laporan dibuka lagi.')}
          >
            Buka lagi
          </Button>
        ) : (
          <Button
            size="lg"
            fullWidth
            icon={<CheckCircle2 size={20} aria-hidden />}
            disabled={busy}
            onClick={() =>
              update({ status: 'CLOSED', vet_advice: advice }, 'Laporan ditandai selesai.')
            }
          >
            Tandai selesai
          </Button>
        )}
      </GlassCard>
    </>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="LAPORAN GEJALA PEKERJA"
        title={`${o.house_name} · ${day}`}
        backTo="/pemilik/kesehatan"
        badge={<Badge tone={o.status === 'CLOSED' ? 'ok' : 'info'}>{STATUS_LABELS[o.status]}</Badge>}
      />

      {message && (
        <Banner tone={message.kind === 'success' ? 'success' : 'error'}>{message.text}</Banner>
      )}

      <StickyPanel aside={actionAside}>
        <Card stack>
          <div className="muted">
            {formatDateTime(o.observed_at)} WITA · dilaporkan oleh {o.created_by_name}
            {o.affected_count !== null &&
              ` · perkiraan ${formatNumber(o.affected_count)} ekor terkena`}
          </div>
          <div>
            <strong>Gejala yang terlihat</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 22 }}>
              {o.symptoms.map((code) => (
                <li key={code}>{SYMPTOMS[code] ?? code}</li>
              ))}
              {o.other_symptoms && <li>Lainnya: {o.other_symptoms}</li>}
            </ul>
          </div>
          {o.notes && (
            <div>
              <strong>Catatan pekerja</strong>
              <p style={{ marginTop: 4 }}>{o.notes}</p>
            </div>
          )}
          <Banner tone="warning">
            Ini bukan diagnosis. Hubungi dokter hewan untuk pemeriksaan dan saran pengobatan.
          </Banner>
        </Card>

        {o.photo_ids.length > 0 ? (
          <Card stack aria-label="Foto">
            <h2>Foto dari pekerja</h2>
            <div className="photo-grid">
              {o.photo_ids.map((photoId, i) => (
                <AuthImage
                  key={photoId}
                  photoId={photoId}
                  alt={`Foto ${i + 1} ${o.house_name}`}
                />
              ))}
            </div>
          </Card>
        ) : (
          <Card>
            <p className="muted">Foto belum terkirim dari HP pekerja.</p>
          </Card>
        )}
      </StickyPanel>
    </div>
  )
}
