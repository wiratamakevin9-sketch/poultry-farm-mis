import { ArrowUp, FileText, Loader2, Sparkles, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import {
  Badge,
  Banner,
  Button,
  GlassCard,
  PageHeader,
  StickyPanel,
} from '../../components/ui'
import { DISCLAIMER_ID } from '../../lib/diseaseRanker'
import { formatDateTime } from '../../lib/format'
import { FormattedAssistantText, type CitationRef } from '../../lib/formatMarkdown'

interface AssistantEntry {
  id: string
  question: string
  answer: string
  citations: CitationRef[]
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

/** UC11: Owner-only online farm assistant — conversational Gemini-style chat + sticky "Sumber data". */
export default function AssistantPage() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [geminiEnabled, setGeminiEnabled] = useState<boolean | null>(null)
  const [question, setQuestion] = useState('')
  const [history, setHistory] = useState<AssistantEntry[]>([])
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const threadEndRef = useRef<HTMLDivElement | null>(null)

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

  // Chronological order: oldest at top, newest at bottom (like Gemini / ChatGPT)
  const chronological = [...history].reverse()
  const hasConversation = chronological.length > 0 || pendingQuestion !== null

  function scrollChatToBottom() {
    if (typeof window === 'undefined') return
    const run = () => {
      const target = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      )
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: target, behavior: 'smooth' })
      }
      if (typeof threadEndRef.current?.scrollIntoView === 'function') {
        threadEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(run))
    } else {
      run()
    }
  }

  useEffect(() => {
    if (hasConversation) {
      scrollChatToBottom()
    }
  }, [history.length, pendingQuestion, hasConversation])

  async function ask(text: string) {
    const q = text.trim()
    if (!q || !online || asking) return
    setError('')
    setAsking(true)
    setPendingQuestion(q)
    setQuestion('')
    try {
      const res = await api<AssistantEntry>('/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      })
      setHistory((prev) => [res, ...prev])
    } catch (err) {
      setError((err as Error).message)
      setQuestion(q)
    } finally {
      setPendingQuestion(null)
      setAsking(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(question)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (online && !asking && question.trim().length >= 2) {
        ask(question)
      }
    }
  }

  // Unique recent citations across conversation for the sticky "Sumber data" right panel
  const allCitations = Array.from(
    new Map(
      history
        .flatMap((h) => h.citations)
        .map((c) => [`${c.kind}-${c.id}`, c]),
    ).values(),
  )

  const sourcesPanel = (
    <GlassCard stack aria-label="Sumber data">
      <span className="eyebrow">RUJUKAN TERKUTIP</span>
      <div className="row">
        <FileText size={20} aria-hidden />
        <h2>Sumber data</h2>
      </div>
      {allCitations.length === 0 ? (
        <p className="muted">
          Catatan harian dan peringatan yang dipakai asisten untuk menjawab pertanyaan Anda akan
          muncul di sini agar mudah diperiksa.
        </p>
      ) : (
        <ul className="item-list">
          {allCitations.map((c) => (
            <li key={`${c.kind}-${c.id}`}>
              <Link to={c.link} className="tap-link row--between" style={{ width: '100%' }}>
                <span>{c.label}</span>
                <Badge tone={c.kind === 'ALERT' ? 'warn' : 'info'}>
                  {c.kind === 'ALERT' ? 'Peringatan' : 'Catatan'}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  )

  const composer = (
    <form className="chat-composer" onSubmit={onSubmit}>
      <label htmlFor="assistant-q" className="sr-only">
        Tulis pertanyaan tentang data peternakan
      </label>
      <textarea
        id="assistant-q"
        className="chat-composer__input"
        rows={1}
        maxLength={1000}
        value={question}
        disabled={!online || asking}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Tanya tentang produksi telur, pakan, cuaca, atau peringatan…"
      />
      <div className="chat-composer__actions">
        <span className="chat-composer__hint">Tekan Enter untuk kirim</span>
        <Button
          type="submit"
          icon={
            asking ? (
              <Loader2 size={18} className="spin" aria-hidden />
            ) : (
              <ArrowUp size={18} aria-hidden />
            )
          }
          disabled={!online || asking || question.trim().length < 2}
        >
          {asking ? 'Memproses…' : 'Tanya asisten'}
        </Button>
      </div>
    </form>
  )

  return (
    <div className="stack">
      <PageHeader
        eyebrow="UC11 · ASISTEN AI PEMILIK"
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

      <StickyPanel aside={sourcesPanel}>
        <div className="chat-shell">
          {!hasConversation ? (
            <section className="chat-welcome" aria-label="Mulai percakapan">
              <div className="chat-welcome__emblem" aria-hidden>
                <Sparkles size={30} />
              </div>
              <h2 className="chat-welcome__title">Sebaiknya kita mulai dari mana?</h2>
              <p className="muted chat-welcome__subtitle">
                Tanyakan kondisi kandang, tren produksi telur, sisa pakan, atau peringatan terbaru
                berdasarkan data peternakan Anda.
              </p>

              <div className="chat-welcome__composer">{composer}</div>

              <div className="chat-suggestions" aria-label="Contoh pertanyaan cepat">
                {SAMPLE_QUESTIONS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    className="filter-chip chat-suggestion-chip"
                    disabled={!online || asking}
                    onClick={() => ask(sample)}
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <>
              <section className="chat-thread" aria-label="Percakapan asisten peternakan">
                {chronological.map((item) => (
                  <article key={item.id} className="chat-turn">
                    {/* User message bubble (right-aligned) */}
                    <div className="chat-msg chat-msg--user">
                      <div className="chat-bubble chat-bubble--user">
                        <div>{item.question}</div>
                        <div className="chat-bubble__time">
                          {formatDateTime(item.created_at)}
                        </div>
                      </div>
                    </div>

                    {/* Assistant message (open, airy editorial layout on the left) */}
                    <div className="chat-msg chat-msg--ai">
                      <div className="chat-ai-avatar" aria-hidden>
                        <Sparkles size={18} />
                      </div>
                      <div className="chat-ai-body">
                        <div className="chat-ai-meta">
                          <strong>Asisten Peternakan</strong>
                          <span className="muted">{formatDateTime(item.created_at)}</span>
                        </div>
                        <FormattedAssistantText
                          text={item.answer}
                          citations={item.citations}
                        />
                        {item.citations.length > 0 && (
                          <div className="chat-ai-sources">
                            {item.citations.map((c) => (
                              <Badge
                                key={`${c.kind}-${c.id}`}
                                tone={c.kind === 'ALERT' ? 'warn' : 'info'}
                              >
                                {c.label}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                ))}

                {pendingQuestion && (
                  <article className="chat-turn" aria-live="polite">
                    <div className="chat-msg chat-msg--user">
                      <div className="chat-bubble chat-bubble--user">{pendingQuestion}</div>
                    </div>
                    <div className="chat-msg chat-msg--ai">
                      <div className="chat-ai-avatar" aria-hidden>
                        <Sparkles size={18} />
                      </div>
                      <div className="chat-ai-body">
                        <div className="chat-ai-meta">
                          <strong>Asisten Peternakan</strong>
                        </div>
                        <div className="chat-thinking">
                          <Loader2 size={18} className="spin" aria-hidden />
                          <span>Sedang membaca data peternakan Anda…</span>
                        </div>
                      </div>
                    </div>
                  </article>
                )}

                <div ref={threadEndRef} />
              </section>

              <div className="chat-dock">
                <div className="chat-dock__chips" aria-label="Pertanyaan cepat">
                  {SAMPLE_QUESTIONS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      className="filter-chip chat-suggestion-chip"
                      disabled={!online || asking}
                      onClick={() => ask(sample)}
                    >
                      {sample}
                    </button>
                  ))}
                </div>
                {composer}
              </div>
            </>
          )}
        </div>
      </StickyPanel>
    </div>
  )
}
