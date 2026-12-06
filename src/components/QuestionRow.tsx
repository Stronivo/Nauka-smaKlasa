import { Link } from 'react-router-dom'
import { ImageIcon } from 'lucide-react'
import { useApp } from '../store'
import { QUESTION_TYPE_SHORT } from '../lib/grading'
import { colorOf } from '../lib/palette'
import type { Question } from '../lib/types'

export function masteryLabel(box: number, attempts: number) {
  if (!attempts) return { text: 'Nowe', color: 'var(--ink-3)' }
  if (box >= 4) return { text: 'Opanowane', color: 'var(--good)' }
  if (box >= 2) return { text: 'W trakcie', color: 'var(--warn)' }
  return { text: 'Trudne', color: 'var(--bad)' }
}

export function stripFill(s: string) {
  return s.replace(/\[\[(.+?)\]\]/g, '____')
}

export function QuestionRow({ question: q, showSubject = true, right }: { question: Question; showSubject?: boolean; right?: React.ReactNode }) {
  const { data } = useApp()
  const p = data.progress.get(q.id)
  const subject = data.subjects.find((s) => s.id === q.subjectId)
  const topic = data.topics.find((t) => t.id === q.topicId)
  const ml = masteryLabel(p?.box ?? 0, p?.attempts ?? 0)
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/60">
      <Link to={`/pytania/${q.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="chip shrink-0 !h-6 !px-2 !text-[0.68rem]">{QUESTION_TYPE_SHORT[q.type]}</span>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[0.92rem] font-semibold leading-snug">
            {q.imageFileId && <ImageIcon size={13} className="mr-1 inline text-ink-3" />}
            {stripFill(q.prompt)}
          </div>
          <div className="mt-0.5 truncate text-xs text-ink-3">
            {showSubject && subject && <span style={{ color: colorOf(subject.color).hex }}>{subject.name}</span>}
            {showSubject && subject && topic && ' · '}
            {topic?.name}
            {!subject && !topic && 'Bez przypisania'}
          </div>
        </div>
      </Link>
      <div className="flex shrink-0 items-center gap-3">
        {p?.attempts ? (
          <span className="num hidden text-xs text-ink-3 sm:inline">
            {p.correct}/{p.attempts}
          </span>
        ) : null}
        <span className="text-xs font-bold" style={{ color: ml.color }}>
          {ml.text}
        </span>
        {right}
      </div>
    </div>
  )
}
