import { Link } from 'react-router-dom'
import { FileText, Images, NotebookPen } from 'lucide-react'
import { useApp } from '../store'
import { useFileUrl } from '../hooks/useLive'
import { relativeDay } from '../lib/stats'
import { colorOf } from '../lib/palette'
import type { Material } from '../lib/types'

export const KIND_LABEL: Record<Material['kind'], string> = { images: 'Zdjęcia', pdf: 'PDF', note: 'Notatka' }
export const KIND_ICON = { images: Images, pdf: FileText, note: NotebookPen }

export function MaterialCard({ material: m, showSubject = false }: { material: Material; showSubject?: boolean }) {
  const { data } = useApp()
  const thumb = useFileUrl(m.kind === 'images' ? m.fileIds[0] : null)
  const subject = data.subjects.find((s) => s.id === m.subjectId)
  const topic = data.topics.find((t) => t.id === m.topicId)
  const qCount = data.questions.filter((q) => q.materialId === m.id).length
  const Icon = KIND_ICON[m.kind]
  const c = colorOf(subject?.color)
  const preview = m.note.replace(/[#>*=_!\-\[\]`]/g, '').replace(/\s+/g, ' ').trim()
  return (
    <Link to={`/materialy/${m.id}`} className="card-flat group flex overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow)]">
      <div className="relative w-24 shrink-0 overflow-hidden bg-surface-2 sm:w-28">
        {thumb.url ? (
          <img src={thumb.url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center" style={{ color: c.hex, background: `color-mix(in oklab, ${c.hex} 10%, var(--surface-2))` }}>
            <Icon size={26} strokeWidth={1.6} />
          </div>
        )}
        {m.kind === 'images' && m.fileIds.length > 1 && (
          <span className="num absolute right-1.5 bottom-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[0.65rem] font-bold text-white">{m.fileIds.length} str.</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-center gap-2 text-[0.7rem] font-semibold tracking-wide text-ink-3 uppercase">
          <Icon size={12} /> {KIND_LABEL[m.kind]}
          {showSubject && subject && (
            <>
              <span>·</span>
              <span style={{ color: c.hex }} className="truncate">
                {subject.name}
              </span>
            </>
          )}
        </div>
        <h3 className="mt-1 line-clamp-2 font-bold leading-snug">{m.title}</h3>
        {topic && <div className="mt-0.5 truncate text-xs text-ink-2">{topic.name}</div>}
        {preview && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-3">{preview}</p>}
        <div className="mt-auto flex items-center gap-3 pt-2 text-[0.7rem] font-medium text-ink-3">
          <span>{relativeDay(m.updatedAt)}</span>
          {qCount > 0 && <span>{qCount} pytań</span>}
          {m.masteredKeys.length > 0 && <span className="text-good">{m.masteredKeys.length} opanowanych</span>}
        </div>
      </div>
    </Link>
  )
}
