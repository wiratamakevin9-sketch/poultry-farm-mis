import { MessageSquare, Send, Sparkles, WifiOff } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { Badge, Banner, Button, Card, EmptyState, PageHeader } from '../../components/ui'
import { DISCLAIMER_ID } from '../../lib/diseaseRanker'
import { formatDateTime } from '../../lib/format'

interface Citation {
  kind: 'RECORD' | 'ALERT'
  id: string
  label: string
  link: string
}

interface AssistantEntry {
  id: string
  question: string
  answer: string
  citations: Citation[]
  model: string
  latency_ms: number
  created_at: string
}

const SAMPLE_QUESTIONS = [
  'Buatkan ringkasan kondisi peternakan minggu ini.',
  'Kandang mana yang produksi telurnya paling turun?',
  'Berapa sisa stok batch pakan saat ini?',
  'Apakah ada peringatan produksi atau masa henti obat yang aktif?',
]

/** UC11: Owner-only online farm assistant powered by Gemini with record citations. */
export default function AssistantPage() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [geminiEnabled, setGeminiEnabled] = useState<boolean | null>(null)
  const [question, setQuestion] = useState('')
  const [history, setHistory] = useState<AssistantEntry[]>([])
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    api<{ gemini_enabled?: boolean }>('/auth/config')
      .then((c) => setGeminiEnabled(Boolean(c.gemini_enabled)))
      .catch(() => setGeminiEnabled(null))
    api<AssistantEntry[]>('/assistant/history')
      .then(setHistory)
      .catch(() => {})
  }, [online])

  async function ask(text: string) {
    const q = text.trim()
    if (!q || !online) return
    setError('')
    setAsking(true)
    try {
      const res = await api<AssistantEntry>('/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      })
      setHistory((prev) => [res, ...prev])
      setQuestion('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setAsking(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(question)
  }

  return (
    <div className="stack">
      <PageHeader
        title="Asisten peternakan"
        subtitle="Tanya ringkasan produksi, stok pakan, cuaca, atau peringatan berdasarkan data peternakan Anda."
        backTo="/pemilik/dashboard"
      />

      {!online && (
        <Banner tone="warning">
          <span className="row" style={{ gap: 6 }}>
            <WifiOff size={18} aria-hidden />
            <span>Asisten peternakan membutuhkan koneksi internet.</span>
          </span>
        </Banner>
      )}
      {online && geminiEnabled === false && (
        <Banner tone="warning">
          Fitur Asisten AI belum diaktifkan di server (GEMINI_API_KEY belum diisi).
        </Banner>
      )}
      <Banner tone="info">
        Asisten tidak pernah memberikan diagnosis penyakit atau dosis obat. {DISCLAIMER_ID}
      </Banner>
      {error && <Banner tone="error">{error}</Banner>}

      <Card stack>
        <form className="stack-sm" onSubmit={onSubmit}>
          <label htmlFor="assistant-q">
            <span>Tulis pertanyaan tentang data peternakan</span>
            <textarea
              id="assistant-q"
              rows={3}
              maxLength={1000}
              value={question}
              disabled={!online || asking}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Contoh: Kandang mana yang HDP-nya turun minggu ini?"
            />
          </label>
          <Button
            type="submit"
            size="lg"
            fullWidth
            icon={<Send size={20} aria-hidden />}
            disabled={!online || asking || question.trim().length < 2}
          >
            {asking ? 'Memproses jawaban…' : 'Tanya asisten'}
          </Button>
        </form>

        <div className="stack-sm">
          <span className="muted">Contoh pertanyaan cepat:</span>
          <div className="row">
            {SAMPLE_QUESTIONS.map((sample) => (
              <Button
                key={sample}
                type="button"
                variant="secondary"
                disabled={!online || asking}
                onClick={() => ask(sample)}
              >
                {sample}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <section className="stack-sm" aria-labelledby="assistant-history-heading">
        <h2 id="assistant-history-heading" style={{ margin: 0 }}>
          Riwayat tanya jawab
        </h2>
        {history.length === 0 ? (
          <EmptyState
            icon={<Sparkles size={28} aria-hidden />}
            title="Belum ada percakapan"
            description="Ajukan pertanyaan tentang produksi telur, pakan, cuaca, biosekuriti, atau peringatan kandang."
          />
        ) : (
          history.map((item) => (
            <Card key={item.id} stack>
              <div className="row-between">
                <strong>
                  <MessageSquare
                    size={16}
                    aria-hidden
                    style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  />
                  {item.question}
                </strong>
                <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
                  {formatDateTime(item.created_at)}
                </span>
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{item.answer}</div>
              {item.citations.length > 0 && (
                <div className="stack-sm">
                  <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
                    Data rujukan:
                  </span>
                  <div className="row">
                    {item.citations.map((c) => (
                      <Link key={`${c.kind}-${c.id}`} to={c.link} className="tap-link">
                        <Badge tone={c.kind === 'ALERT' ? 'warn' : 'info'}>{c.label}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))
        )}
      </section>
    </div>
  )
}
