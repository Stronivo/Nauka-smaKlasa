import { Fragment, type ReactNode } from 'react'
import { AlertCircle, BookA, Lightbulb } from 'lucide-react'
import { useFileUrl } from '../hooks/useLive'

/* A tiny, safe markdown dialect for study notes (no HTML injection – everything is rendered as React nodes).

   # / ## / ###      headings (each heading starts a new learning section)
   - item / 1. item list
   > text            definition
   ! text            important – worth remembering
   Przykład: text    example
   ==text==          highlighted term
   **bold** *italic* `code`
   ![[2]]            embed photo no. 2 of this material
   ---               divider
*/

type Block =
  | { t: 'h'; level: number; text: string }
  | { t: 'p'; text: string }
  | { t: 'ul' | 'ol'; items: string[] }
  | { t: 'def' | 'imp' | 'ex'; text: string }
  | { t: 'img'; n: number }
  | { t: 'hr' }

export interface NoteSection {
  key: string
  title: string | null
  level: number
  blocks: Block[]
}

function hash(s: string) {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) out.push({ t: 'p', text: para.join(' ') })
    para = []
  }
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const line = raw.trim()
    if (!line) {
      flush()
      continue
    }
    let m: RegExpMatchArray | null
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      flush()
      out.push({ t: 'h', level: m[1].length, text: m[2] })
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flush()
      out.push({ t: 'hr' })
    } else if ((m = line.match(/^!\[\[(\d+)\]\]$/))) {
      flush()
      out.push({ t: 'img', n: Number(m[1]) })
    } else if ((m = line.match(/^[-*•]\s+(.*)$/))) {
      flush()
      const last = out[out.length - 1]
      if (last?.t === 'ul') last.items.push(m[1])
      else out.push({ t: 'ul', items: [m[1]] })
    } else if ((m = line.match(/^\d+[.)]\s+(.*)$/))) {
      flush()
      const last = out[out.length - 1]
      if (last?.t === 'ol') last.items.push(m[1])
      else out.push({ t: 'ol', items: [m[1]] })
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flush()
      const last = out[out.length - 1]
      if (last?.t === 'def') last.text += '\n' + m[1]
      else out.push({ t: 'def', text: m[1] })
    } else if ((m = line.match(/^!\s+(.*)$/))) {
      flush()
      out.push({ t: 'imp', text: m[1] })
    } else if ((m = line.match(/^przyk[łl]ad\s*:\s*(.*)$/i))) {
      flush()
      out.push({ t: 'ex', text: m[1] })
    } else {
      para.push(line)
    }
  }
  flush()
  return out
}

export function parseSections(src: string): NoteSection[] {
  const blocks = parseBlocks(src)
  if (!blocks.length) return []
  const hasHeadings = blocks.some((b) => b.t === 'h')
  const sections: NoteSection[] = []
  if (hasHeadings) {
    let cur: NoteSection | null = null
    blocks.forEach((b) => {
      if (b.t === 'h') {
        cur = { key: '', title: b.text, level: b.level, blocks: [] }
        sections.push(cur)
      } else {
        if (!cur) {
          cur = { key: '', title: null, level: 0, blocks: [] }
          sections.push(cur)
        }
        cur.blocks.push(b)
      }
    })
  } else {
    // no headings: every block is a short learning card
    blocks.forEach((b) => sections.push({ key: '', title: null, level: 0, blocks: [b] }))
  }
  const seen = new Map<string, number>()
  sections.forEach((s) => {
    const base = hash((s.title ?? '') + '|' + JSON.stringify(s.blocks).slice(0, 200))
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    s.key = n ? `${base}-${n}` : base
  })
  return sections
}

/* ---------- inline ---------- */

export function Inline({ text }: { text: string }) {
  const nodes: ReactNode[] = []
  const re = /(\*\*(.+?)\*\*|==(.+?)==|`(.+?)`|\*(.+?)\*|_(.+?)_)/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index))
    if (m[2]) nodes.push(<strong key={k++}><Inline text={m[2]} /></strong>)
    else if (m[3]) nodes.push(<mark key={k++}><Inline text={m[3]} /></mark>)
    else if (m[4]) nodes.push(<code key={k++}>{m[4]}</code>)
    else if (m[5] || m[6]) nodes.push(<em key={k++}>{m[5] || m[6]}</em>)
    last = m.index + m[0].length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return <>{nodes}</>
}

function MultiLine({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          <Inline text={l} />
        </Fragment>
      ))}
    </>
  )
}

function EmbeddedImage({ fileId, n, onOpen }: { fileId?: string; n: number; onOpen?: (n: number) => void }) {
  const { url } = useFileUrl(fileId)
  if (!fileId) return <p className="text-sm text-ink-3">[Brak zdjęcia nr {n}]</p>
  return (
    <figure className="my-4">
      <button type="button" onClick={() => onOpen?.(n - 1)} className="block w-full overflow-hidden rounded-xl border border-line bg-surface-2">
        {url && <img src={url} alt={`Zdjęcie ${n}`} className="max-h-96 w-full object-contain" />}
      </button>
      <figcaption className="mt-1.5 text-center text-xs text-ink-3">Strona {n}</figcaption>
    </figure>
  )
}

export function Blocks({ blocks, fileIds = [], onOpenImage }: { blocks: Block[]; fileIds?: string[]; onOpenImage?: (i: number) => void }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': {
            const H = (`h${b.level}` as 'h1' | 'h2' | 'h3')
            return <H key={i}><Inline text={b.text} /></H>
          }
          case 'p':
            return <p key={i}><Inline text={b.text} /></p>
          case 'ul':
            return <ul key={i}>{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</ul>
          case 'ol':
            return <ol key={i}>{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</ol>
          case 'hr':
            return <hr key={i} />
          case 'img':
            return <EmbeddedImage key={i} n={b.n} fileId={fileIds[b.n - 1]} onOpen={onOpenImage} />
          case 'def':
            return (
              <div key={i} className="my-3 flex gap-3 rounded-xl border-l-[3px] border-ink bg-surface-2 px-4 py-3">
                <BookA size={17} className="mt-1 shrink-0 text-ink-2" />
                <div>
                  <div className="kicker mb-0.5">Definicja</div>
                  <MultiLine text={b.text} />
                </div>
              </div>
            )
          case 'imp':
            return (
              <div key={i} className="my-3 flex gap-3 rounded-xl border-l-[3px] border-accent bg-accent-soft px-4 py-3">
                <AlertCircle size={17} className="mt-1 shrink-0 text-accent" />
                <div>
                  <div className="kicker mb-0.5 !text-accent">Zapamiętaj</div>
                  <Inline text={b.text} />
                </div>
              </div>
            )
          case 'ex':
            return (
              <div key={i} className="my-3 flex gap-3 rounded-xl border-l-[3px] border-good bg-good-soft px-4 py-3">
                <Lightbulb size={17} className="mt-1 shrink-0 text-good" />
                <div>
                  <div className="kicker mb-0.5 !text-good">Przykład</div>
                  <Inline text={b.text} />
                </div>
              </div>
            )
        }
      })}
    </>
  )
}

export function NotePreview({ text, fileIds }: { text: string; fileIds?: string[] }) {
  return (
    <div className="prose-note">
      <Blocks blocks={parseBlocks(text)} fileIds={fileIds} />
    </div>
  )
}

export const NOTE_HELP: { syntax: string; label: string }[] = [
  { syntax: '## Tytuł sekcji', label: 'Nagłówek — zaczyna nową sekcję do nauki' },
  { syntax: '> Fotosynteza to…', label: 'Definicja' },
  { syntax: '! Ważne do zapamiętania', label: 'Wyróżniona informacja' },
  { syntax: 'Przykład: …', label: 'Przykład' },
  { syntax: '==pojęcie==', label: 'Wyróżnione pojęcie' },
  { syntax: '**pogrubienie**', label: 'Pogrubienie' },
  { syntax: '- punkt', label: 'Lista' },
  { syntax: '![[1]]', label: 'Wstaw zdjęcie nr 1 z tego materiału' },
]
