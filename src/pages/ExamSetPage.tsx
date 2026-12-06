import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Clock, FileStack, ListPlus, Loader2, MoreHorizontal, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { confirmDialog, cx, EmptyState, Menu, MenuItem, Modal, SectionTitle, Segmented, SubjectGlyph } from '../components/ui'
import { FileDrop, PdfBadge } from '../components/FileDrop'
import { ImageViewer, PdfViewer, Img } from '../components/Viewers'
import { QuestionRow, stripFill } from '../components/QuestionRow'
import { ExamSetModal } from './Exam'
import { getOne, put } from '../lib/db'
import { deleteExamSet, deleteFiles, saveFiles } from '../lib/ops'
import { normalize, QUESTION_TYPE_SHORT } from '../lib/grading'
import { formatDuration, relativeDay } from '../lib/stats'
import type { ExamSet, StoredFile } from '../lib/types'

export default function ExamSetPage() {
  const { id } = useParams()
  const { data, dataLoaded } = useApp()
  const set = data.examSets.find((s) => s.id === id)
  if (!set) {
    if (!dataLoaded) return null
    return <EmptyState title="Nie znaleziono zestawu" action={<Link className="btn btn-primary" to="/egzamin">Wróć</Link>} />
  }
  return <SetBody key={set.id} set={set} />
}

function SetBody({ set }: { set: ExamSet }) {
  const profile = useProfile()
  const { data, toast } = useApp()
  const navigate = useNavigate()
  const [edit, setEdit] = useState(false)
  const [picker, setPicker] = useState(false)
  const [tab, setTab] = useState<'tasks' | 'sheets' | 'history'>('tasks')
  const [uploading, setUploading] = useState(false)
  const [note, setNote] = useState(set.note)
  const subject = data.subjects.find((s) => s.id === set.subjectId)
  const byId = new Map(data.questions.map((q) => [q.id, q]))
  const questions = set.questionIds.map((qid) => byId.get(qid)).filter(Boolean) as typeof data.questions
  const attempts = data.sessions.filter((s) => s.examSetId === set.id)

  const update = (patch: Partial<ExamSet>) => put('examSets', { ...set, ...patch, updatedAt: Date.now() })

  const move = (i: number, d: -1 | 1) => {
    const ids = [...set.questionIds]
    const j = i + d
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    update({ questionIds: ids })
  }

  const upload = async (files: File[]) => {
    setUploading(true)
    try {
      const ids = await saveFiles(profile.id, files)
      await update({ fileIds: [...set.fileIds, ...ids] })
      toast({ kind: 'success', title: `Dodano ${files.length} ${files.length === 1 ? 'plik' : 'pliki'}` })
    } catch (e) {
      toast({ kind: 'error', title: 'Nie udało się zapisać pliku', body: e instanceof Error ? e.message : undefined })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <Link to="/egzamin" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={15} /> Egzamin
      </Link>
      <section className="card anim-rise p-6 sm:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              {subject && <SubjectGlyph subject={subject} size={24} />}
              <span className="kicker">{subject?.name ?? 'Zestaw egzaminacyjny'}</span>
            </div>
            <h1 className="display text-[2rem] sm:text-[2.5rem]">{set.name}</h1>
            {set.description && <p className="mt-2 max-w-2xl text-ink-2">{set.description}</p>}
            <div className="num mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-3">
              <span>{questions.length} zadań</span>
              <span>{set.fileIds.length} arkuszy</span>
              <span className="flex items-center gap-1"><Clock size={13} /> {set.timeLimitMin ? `${set.timeLimitMin} min` : 'bez limitu'}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Menu trigger={(t) => <button className="btn btn-outline btn-icon" onClick={t} aria-label="Opcje"><MoreHorizontal size={18} /></button>}>
              {(close) => (
                <>
                  <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), setEdit(true))}>Edytuj zestaw</MenuItem>
                  <MenuItem
                    icon={<Trash2 size={15} />}
                    danger
                    onClick={async () => {
                      close()
                      const ok = await confirmDialog({ title: 'Usunąć zestaw?', body: 'Zostaną usunięte arkusze z zestawu. Zadania (pytania) zostaną w banku pytań.', confirmLabel: 'Usuń', danger: true })
                      if (!ok) return
                      await deleteExamSet(set.id)
                      navigate('/egzamin', { replace: true })
                    }}
                  >
                    Usuń zestaw
                  </MenuItem>
                </>
              )}
            </Menu>
            <button className="btn btn-primary btn-lg" disabled={!questions.length} onClick={() => navigate(`/sesja?mode=exam&set=${set.id}`)}>
              <Play size={17} fill="currentColor" /> Rozpocznij egzamin
            </button>
          </div>
        </div>
      </section>

      <div className="scrollbar-none my-6 overflow-x-auto">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'tasks', label: `Zadania ${questions.length}` },
            { value: 'sheets', label: `Arkusze ${set.fileIds.length}` },
            { value: 'history', label: `Podejścia ${attempts.length}` },
          ]}
        />
      </div>

      {tab === 'tasks' && (
        <section>
          <div className="mb-3 flex flex-wrap justify-end gap-2">
            <button className="btn btn-outline btn-sm" onClick={() => setPicker(true)} disabled={!data.questions.length}>
              <ListPlus size={15} /> Dodaj z banku pytań
            </button>
            <Link className="btn btn-primary btn-sm" to={`/pytania/nowe?set=${set.id}${set.subjectId ? `&subject=${set.subjectId}` : ''}`}>
              <Plus size={15} /> Nowe zadanie
            </Link>
          </div>
          {questions.length ? (
            <div className="card-flat divide-y divide-line">
              {questions.map((q, i) => (
                <div key={q.id} className="flex items-center">
                  <span className="num w-10 shrink-0 pl-4 text-sm font-bold text-ink-3">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <QuestionRow
                      question={q}
                      right={
                        <span className="flex">
                          <button className="btn btn-ghost btn-icon !h-8 !w-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="W górę"><ArrowUp size={14} /></button>
                          <button className="btn btn-ghost btn-icon !h-8 !w-8" disabled={i === questions.length - 1} onClick={() => move(i, 1)} aria-label="W dół"><ArrowDown size={14} /></button>
                          <button className="btn btn-ghost btn-icon !h-8 !w-8" onClick={() => update({ questionIds: set.questionIds.filter((x) => x !== q.id) })} aria-label="Usuń z zestawu" title="Usuń z zestawu"><X size={14} /></button>
                        </span>
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Zestaw nie ma jeszcze zadań"
              body="Przepisz zadania z arkusza jako pytania (z kluczem odpowiedzi) albo wybierz gotowe z banku pytań."
              action={
                <Link className="btn btn-primary" to={`/pytania/nowe?set=${set.id}${set.subjectId ? `&subject=${set.subjectId}` : ''}`}>
                  <Plus size={16} /> Dodaj zadanie
                </Link>
              }
            />
          )}
          <div className="mt-6">
            <SectionTitle>Notatki do zestawu</SectionTitle>
            <textarea
              className="textarea"
              rows={3}
              value={note}
              placeholder="np. klucz do zadań otwartych, kryteria oceniania, uwagi po próbie…"
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => note !== set.note && update({ note })}
            />
          </div>
        </section>
      )}

      {tab === 'sheets' && <Sheets set={set} uploading={uploading} onUpload={upload} onRemove={async (fid) => {
        const ok = await confirmDialog({ title: 'Usunąć arkusz?', confirmLabel: 'Usuń', danger: true })
        if (!ok) return
        await deleteFiles([fid])
        await update({ fileIds: set.fileIds.filter((x) => x !== fid) })
      }} />}

      {tab === 'history' &&
        (attempts.length ? (
          <div className="card-flat divide-y divide-line">
            {attempts.map((s) => (
              <div key={s.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="num title w-16 text-xl">{s.total ? Math.round((s.correctCount / s.total) * 100) : 0}%</div>
                <div className="flex-1">
                  <div className="font-semibold">{new Date(s.startedAt).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                  <div className="num text-xs text-ink-3">
                    {s.correctCount}/{s.total} poprawnie · {formatDuration(s.durationSec)} · +{s.xpEarned} XP
                  </div>
                </div>
                <span className="text-xs text-ink-3">{relativeDay(s.startedAt)}</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Brak podejść" body="Po rozwiązaniu egzaminu zobaczysz tu swoje wyniki." />
        ))}

      <ExamSetModal open={edit} onClose={() => setEdit(false)} set={set} />
      <QuestionPicker open={picker} onClose={() => setPicker(false)} set={set} onAdd={(ids) => update({ questionIds: [...set.questionIds, ...ids.filter((x) => !set.questionIds.includes(x))] })} />
    </div>
  )
}

function Sheets({ set, uploading, onUpload, onRemove }: { set: ExamSet; uploading: boolean; onUpload: (f: File[]) => void; onRemove: (id: string) => void }) {
  const [meta, setMeta] = useState<Record<string, StoredFile>>({})
  const [active, setActive] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  useEffect(() => {
    let alive = true
    Promise.all(set.fileIds.map((id) => getOne<StoredFile>('files', id))).then((rows) => {
      if (!alive) return
      const m: Record<string, StoredFile> = {}
      rows.forEach((r) => r && (m[r.id] = r))
      setMeta(m)
    })
    return () => {
      alive = false
    }
  }, [set.fileIds])
  const images = set.fileIds.filter((id) => meta[id]?.mime.startsWith('image/'))
  const pdfs = set.fileIds.filter((id) => meta[id]?.mime === 'application/pdf')
  const activePdf = active && pdfs.includes(active) ? active : null
  return (
    <section className="flex flex-col gap-5">
      {set.fileIds.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
          {set.fileIds.map((fid) => (
            <div key={fid} className={cx('group relative aspect-[3/4] overflow-hidden rounded-xl border-2 bg-surface-2', active === fid ? 'border-ink' : 'border-transparent')}>
              <button className="h-full w-full" onClick={() => {
                setActive(fid)
                const i = images.indexOf(fid)
                if (i >= 0) setPage(i)
              }}>
                {meta[fid]?.mime === 'application/pdf' ? <PdfBadge name={meta[fid].name} /> : <Img fileId={fid} className="h-full w-full object-cover" />}
              </button>
              <button className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 hover:bg-bad max-sm:opacity-100" onClick={() => onRemove(fid)} aria-label="Usuń arkusz">
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      {activePdf ? <PdfViewer fileId={activePdf} /> : images.length > 0 && <ImageViewer fileIds={images} index={Math.min(page, images.length - 1)} onIndex={setPage} />}
      {uploading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-line py-8 text-sm text-ink-2"><Loader2 size={16} className="animate-spin" /> Zapisywanie…</div>
      ) : (
        <FileDrop onFiles={onUpload} compact={set.fileIds.length > 0} label={set.fileIds.length ? 'Dodaj kolejne arkusze' : 'Wgraj arkusz egzaminacyjny (PDF lub zdjęcia stron)'} />
      )}
      {!set.fileIds.length && (
        <p className="flex items-center gap-2 text-sm text-ink-3"><FileStack size={15} /> Arkusze możesz przeglądać obok, a zadania z kluczem dodać w zakładce „Zadania”.</p>
      )}
    </section>
  )
}

function QuestionPicker({ open, onClose, set, onAdd }: { open: boolean; onClose: () => void; set: ExamSet; onAdd: (ids: string[]) => void }) {
  const { data } = useApp()
  const [q, setQ] = useState('')
  const [subject, setSubject] = useState(set.subjectId ?? '')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const list = useMemo(() => {
    const nq = normalize(q)
    return data.questions.filter((x) => !set.questionIds.includes(x.id) && (!subject || x.subjectId === subject) && (!nq || normalize(x.prompt).includes(nq)))
  }, [data.questions, set.questionIds, subject, q])
  const close = () => {
    setSel(new Set())
    onClose()
  }
  return (
    <Modal
      open={open}
      onClose={close}
      title="Dodaj zadania z banku pytań"
      wide
      footer={
        <>
          <button className="btn btn-ghost mr-auto" onClick={() => setSel(new Set(list.map((x) => x.id)))} disabled={!list.length}>Zaznacz wszystkie</button>
          <button className="btn btn-outline" onClick={close}>Anuluj</button>
          <button className="btn btn-primary" disabled={!sel.size} onClick={() => (onAdd([...sel]), close())}>Dodaj ({sel.size})</button>
        </>
      }
    >
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <div className="relative">
          <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
          <input className="input !pl-10" placeholder="Szukaj…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="select" value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">Wszystkie przedmioty</option>
          {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {list.length ? (
          list.map((x) => (
            <label key={x.id} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-surface-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--ink)]" checked={sel.has(x.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n })} />
              <span className="chip !h-6 shrink-0 !text-[0.68rem]">{QUESTION_TYPE_SHORT[x.type]}</span>
              <span className="line-clamp-2 text-sm font-medium">{stripFill(x.prompt)}</span>
            </label>
          ))
        ) : (
          <p className="p-6 text-center text-sm text-ink-3">Brak pytań do dodania.</p>
        )}
      </div>
    </Modal>
  )
}
