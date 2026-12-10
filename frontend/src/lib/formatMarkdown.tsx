import type { ReactNode } from 'react'

export interface CitationRef {
  kind: 'RECORD' | 'ALERT'
  id: string
  label: string
  link: string
}

const CITATION_TOKEN_RE = /\[(REC|ALERT):([0-9a-fA-F-]+)\]/g

/**
 * Clean raw `[REC:<uuid>]` / `[ALERT:<uuid>]` tags out of prose and replace them with
 * human-readable inline labels (or hide raw UUIDs cleanly when already listed as badges).
 */
function replaceInlineCitations(
  text: string,
  citations: CitationRef[],
  keyPrefix: string,
): ReactNode[] {
  const byId = new Map<string, CitationRef>()
  for (const c of citations) {
    byId.set(c.id.toLowerCase(), c)
  }

  // Collapse adjacent citation tags separated by commas/spaces: "[REC:a], [ALERT:b]" -> clean chips
  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let idx = 0
  CITATION_TOKEN_RE.lastIndex = 0

  while ((match = CITATION_TOKEN_RE.exec(text)) !== null) {
    const start = match.index
    const [full, kind, rawId] = match
    // Trim dangling ", " right before a consecutive citation tag
    let before = text.slice(lastIndex, start)
    if (parts.length > 0 && /^\s*,\s*$/.test(before)) {
      before = ' '
    }
    if (before) {
      parts.push(...renderInlineStyles(before, `${keyPrefix}-t-${idx}`))
    }

    const found = byId.get(rawId.toLowerCase())
    const chipLabel = found
      ? found.label
      : kind === 'ALERT'
        ? 'Peringatan'
        : 'Catatan harian'

    parts.push(
      <span
        key={`${keyPrefix}-c-${idx}`}
        className={`chat-cite-pill ${kind === 'ALERT' ? 'chat-cite-pill--alert' : ''}`}
      >
        {chipLabel}
      </span>,
    )

    lastIndex = start + full.length
    idx += 1
  }

  const tail = text.slice(lastIndex)
  if (tail) {
    parts.push(...renderInlineStyles(tail, `${keyPrefix}-tail`))
  }
  return parts
}

/** Parse inline **bold**, *italic*, and `code` into safe React nodes. */
function renderInlineStyles(text: string, keyPrefix: string): ReactNode[] {
  const tokenRe = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g
  const nodes: ReactNode[] = []
  let last = 0
  let m: RegExpExecArray | null
  let i = 0

  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(text.slice(last, m.index))
    }
    const token = m[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-b-${i}`}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={`${keyPrefix}-i-${i}`}>{token.slice(1, -1)}</em>)
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={`${keyPrefix}-code-${i}`} className="chat-inline-code">
          {token.slice(1, -1)}
        </code>,
      )
    }
    last = m.index + token.length
    i += 1
  }

  if (last < text.length) {
    nodes.push(text.slice(last))
  }
  return nodes
}

/**
 * Lightweight, XSS-safe Markdown renderer tailored for Indonesian farm assistant answers:
 * supports headings, bold section titles, ordered & unordered lists, inline bold/italic/code,
 * and replaces raw `[REC:<uuid>]` / `[ALERT:<uuid>]` references with readable inline pills.
 */
export function FormattedAssistantText({
  text,
  citations = [],
}: {
  text: string
  citations?: CitationRef[]
}) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []

  let i = 0
  let blockIdx = 0

  while (i < lines.length) {
    const rawLine = lines[i]
    const trimmed = rawLine.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Markdown heading (#, ##, ###)
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/)
    if (headingMatch) {
      blocks.push(
        <h3 key={`b-${blockIdx++}`} className="chat-md__heading">
          {replaceInlineCitations(headingMatch[1], citations, `h-${blockIdx}`)}
        </h3>,
      )
      i += 1
      continue
    }

    // Standalone bold line used as a section title (e.g. "**Rekomendasi:**")
    const boldTitleMatch = trimmed.match(/^\*\*([^*]+)\*\*:?$/)
    if (boldTitleMatch) {
      blocks.push(
        <h3 key={`b-${blockIdx++}`} className="chat-md__heading">
          {boldTitleMatch[1].replace(/:$/, '')}
        </h3>,
      )
      i += 1
      continue
    }

    // Unordered list (- item, * item, • item)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i += 1
      }
      blocks.push(
        <ul key={`b-${blockIdx++}`} className="chat-md__list">
          {items.map((item, idx) => (
            <li key={idx}>{replaceInlineCitations(item, citations, `ul-${blockIdx}-${idx}`)}</li>
          ))}
        </ul>,
      )
      continue
    }

    // Ordered list (1. item, 2. item)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push(
        <ol key={`b-${blockIdx++}`} className="chat-md__olist">
          {items.map((item, idx) => (
            <li key={idx}>{replaceInlineCitations(item, citations, `ol-${blockIdx}-${idx}`)}</li>
          ))}
        </ol>,
      )
      continue
    }

    // Disclaimer line highlighted calmly
    if (/^ini bukan diagnosis\./i.test(trimmed)) {
      blocks.push(
        <p key={`b-${blockIdx++}`} className="chat-md__disclaimer">
          {trimmed}
        </p>,
      )
      i += 1
      continue
    }

    // Regular paragraph (combine contiguous plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^\*\*[^*]+\*\*:?$/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^ini bukan diagnosis\./i.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }
    blocks.push(
      <p key={`b-${blockIdx++}`} className="chat-md__p">
        {replaceInlineCitations(paraLines.join(' '), citations, `p-${blockIdx}`)}
      </p>,
    )
  }

  return <div className="chat-md">{blocks}</div>
}
