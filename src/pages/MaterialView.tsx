import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, Circle, FileQuestion, Images, NotebookPen, Pencil, Play, Plus, FileText } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { useStudyTimer } from '../hooks/useStudyTimer'
import { Blocks, parseSections } from '../components/Note'
import { ImageViewer, PdfViewer } from '../components/Viewers'
import { cx, EmptyState, ProgressBar, Segmented, SubjectGlyph } from '../components/ui'
import { QuestionRow } from '../components/QuestionRow'
import { getOne, put } from '../lib/db'
import { touchMaterial } from '../lib/learning'
import { relativeDay } from '../lib/stats'
import { colorOf } from '../lib/palette'
import { play } from '../lib/sound'
import type { Material, StoredFile } from '../lib/types'

type Tab = 'note' | 'pages' | 'pdf' | 'questions'

export default function MaterialView() {
  const { id } = useParams()
  const profile = useProfile()
  const { data, dataLoaded } = useApp()
  const navigate = useNavigate()
  const m = data.materials.find((x) => x.id === id)
  const touched = useRef<string | null>(null)

  useEffect(() => {
    if (m && touched.current !== m.id) {
      touched.current = m.id
      touchMaterial(m)
    }
  }, [m])

  useStudyTimer(m ? { profileId: profile.id, subjectId: m.subjectId, topicId: m.topicId, materialId: m.id, title: m.title } : null)

  if (!m) {
    if (!dataLoaded) return null
    return <EmptyState title="Nie znaleziono materiału" body="Mógł zostać usunięty." action={<Link className="btn btn-primary" to="/materialy">Materiały</Link>} />
  }
  return <MaterialBody key={m.id} m={m} onEdit={() => navigate(`/materialy/${m.id}/edytuj`)} />
}

function MaterialBody({ m, onEdit }: { m: Material; onEdit: () => void }) {
  const { data, files } = useMaterialFiles(m)
  const navigate = useNavigate()
  const subject = data.subjects.find((s) => s.id === m.subjectId)
  const topic = data.topics.find((t) => t.id === m.topicId)
  const sections = useMemo(() => parseSections(m.note), [m.note])
  const linked = data.questions.filter((q) => q.materialId === m.id)
  const topicQs = m.topicId ? data.questions.filter((q) => q.topicId === m.topicId) : []
  const quizQs = linked.length ? linked : topicQs

  const tabs: { value: Tab; label: React.ReactNode }[] = []
  if (sections.length) tabs.push({ value: 'note', label: <span className="flex items-center gap-1.5"><NotebookPen size={14} /> Notatka</span> })
  if (files.images.length) tabs.push({ value: 'pages', label: <span className="flex items-center gap-1.5"><Images size={14} /> Strony {files.images.length}</span> })
  if (files.pdfs.length) tabs.push({ value: 'pdf', label: <span className="flex items-center gap-1.5"><FileText size={14} /> PDF</span> })
  tabs.push({ value: 'questions', label: <span className="flex items-center gap-1.5"><FileQuestion size={14} /> Pytania {linked.length}</span> })

  const [tabSel, setTab] = useState<Tab | null>(null)
  const tab: Tab = tabSel && tabs.some((t) => t.value === tabSel) ? tabSel : tabs[0].value
  const [page, setPage] = useState(0)
  const [pdfIdx, setPdfIdx] = useState(0)

  const mastered = new Set(m.masteredKeys)
  const validKeys = sections.map((s) => s.key)
  const masteredCount = validKeys.filter((k) => mastered.has(k)).length

  const toggle = async (key: string) => {
    const next = new Set(m.masteredKeys)
    if (next.has(key)) next.delete(key)
    else {
      next.add(key)
      play('click')
    }
    await put('materials', { ...m, masteredKeys: [...next].filter((k) => validKeys.includes(k)) })
  }

  const c = colorOf(subject?.color)
  const imgIndexById = new Map(files.images.map((f, i) => [f, i]))

  return (
    <div>
      <button onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={15} /> Wróć
      </button>

      <header className="anim-rise mb-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {subject ? (
              <Link to={`/przedmioty/${subject.id}`} className="flex items-center gap-2 text-sm font-semibold" style={{ color: c.hex }}>
                <SubjectGlyph subject={subject} size={24} /> {subject.name}
              </Link>
            ) : (
              <span className="kicker">Bez przedmiotu</span>
            )}
            {topic && <span className="chip">{topic.name}</span>}
          </div>
          <h1 className="display text-[2rem] sm:text-[2.6rem]">{m.title}</h1>
          <div className="mt-2 text-sm text-ink-3">Zaktualizowano {relativeDay(m.updatedAt)}</div>
        </div>
        <div className="flex flex-wrap gap-2 md:shrink-0">
          <button className="btn btn-outline" onClick={onEdit}>
            <Pencil size={15} /> Edytuj
          </button>
          <Link className="btn btn-outline" to={`/pytania/nowe?material=${m.id}${m.subjectId ? `&subject=${m.subjectId}` : ''}${m.topicId ? `&topic=${m.topicId}` : ''}`}>
            <Plus size={15} /> Pytanie
          </Link>
          <button
            className="btn btn-primary"
            disabled={!quizQs.length}
            title={quizQs.length ? '' : 'Dodaj pytania do tego materiału lub tematu'}
            onClick={() => navigate(linked.length ? `/sesja?mode=quiz&material=${m.id}` : `/sesja?mode=quiz&subject=${m.subjectId}&topic=${m.topicId}`)}
          >
            <Play size={15} fill="currentColor" /> Sprawdź się {quizQs.length ? `(${quizQs.length})` : ''}
          </button>
        </div>
      </header>

      {tabs.length > 1 && (
        <div className="scrollbar-none mb-5 overflow-x-auto">
          <Segmented value={tab} onChange={setTab} options={tabs} />
        </div>
      )}

      {tab === 'note' && (
        <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
          <div className="flex flex-col gap-3">
            {sections.map((s, i) => {
              const done = mastered.has(s.key)
              return (
                <article
                  key={s.key}
                  className={cx('card anim-rise relative p-5 transition-colors sm:p-6', done && '!bg-good-soft/40')}
                  style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
                >
                  <div className="flex items-start gap-4">
                    <div className="min-w-0 flex-1">
                      {s.title && <h2 className="title mb-1 text-xl">{s.title}</h2>}
                      <div className="prose-note">
                        <Blocks blocks={s.blocks} fileIds={files.all} onOpenImage={(i) => {
                          const idx = imgIndexById.get(files.all[i])
                          if (idx !== undefined) {
                            setPage(idx)
                            setTab('pages')
                          }
                        }} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end border-t border-line pt-3">
                    <button
                      onClick={() => toggle(s.key)}
                      className={cx('btn btn-sm', done ? 'bg-good text-white hover:bg-good/90' : 'btn-outline')}
                    >
                      {done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                      {done ? 'Opanowane' : 'Oznacz jako opanowane'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <div className="card-flat p-5">
              <div className="kicker">Postęp nauki</div>
              <div className="num title mt-2 text-2xl">
                {masteredCount} <span className="text-ink-3">/ {sections.length}</span>
              </div>
              <div className="mt-1 text-xs text-ink-3">sekcji opanowanych</div>
              <ProgressBar className="mt-3" value={sections.length ? masteredCount / sections.length : 0} color="var(--good)" />
              {sections.some((s) => s.title) && (
                <nav className="mt-5 flex flex-col gap-1 border-t border-line pt-4">
                  {sections
                    .filter((s) => s.title)
                    .map((s) => (
                      <div key={s.key} className="flex items-center gap-2 text-sm">
                        {mastered.has(s.key) ? <Check size={14} className="shrink-0 text-good" /> : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-line-strong" />}
                        <span className={cx('truncate', mastered.has(s.key) ? 'text-ink-3' : 'font-medium')}>{s.title}</span>
                      </div>
                    ))}
                </nav>
              )}
              {masteredCount === sections.length && sections.length > 0 && (
                <p className="mt-4 rounded-xl bg-good-soft px-3 py-2 text-sm font-semibold text-good">Całość opanowana. Czas to sprawdzić w quizie!</p>
              )}
            </div>
          </aside>
        </div>
      )}

      {tab === 'pages' && <ImageViewer fileIds={files.images} index={Math.min(page, files.images.length - 1)} onIndex={setPage} />}

      {tab === 'pdf' && (
        <div>
          {files.pdfs.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {files.pdfs.map((f, i) => (
                <button key={f} className={cx('btn btn-sm', i === pdfIdx ? 'btn-primary' : 'btn-outline')} onClick={() => setPdfIdx(i)}>
                  PDF {i + 1}
                </button>
              ))}
            </div>
          )}
          <PdfViewer fileId={files.pdfs[pdfIdx]} />
        </div>
      )}

      {tab === 'questions' &&
        (linked.length ? (
          <div className="card-flat divide-y divide-line">
            {linked.map((q) => (
              <QuestionRow key={q.id} question={q} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<FileQuestion size={22} />}
            title="Brak pytań do tego materiału"
            body="Napisz pytania sprawdzające na podstawie tej strony — potem rozwiążesz je w quizie."
            action={
              <Link className="btn btn-primary" to={`/pytania/nowe?material=${m.id}${m.subjectId ? `&subject=${m.subjectId}` : ''}${m.topicId ? `&topic=${m.topicId}` : ''}`}>
                <Plus size={16} /> Dodaj pytanie
              </Link>
            }
          />
        ))}
    </div>
  )
}

/** Splits the material's files into images and PDFs (needs mime types from the store). */
function useMaterialFiles(m: Material) {
  const { data } = useApp()
  const [meta, setMeta] = useState<Record<string, string>>({})
  useEffect(() => {
    let alive = true
    Promise.all(m.fileIds.map((id) => getOne<StoredFile>('files', id))).then((rows) => {
      if (!alive) return
      const map: Record<string, string> = {}
      rows.forEach((r) => r && (map[r.id] = r.mime))
      setMeta(map)
    })
    return () => {
      alive = false
    }
  }, [m.fileIds])
  const images = m.fileIds.filter((id) => meta[id]?.startsWith('image/'))
  const pdfs = m.fileIds.filter((id) => meta[id] === 'application/pdf')
  return { data, files: { all: m.fileIds, images, pdfs } }
}
