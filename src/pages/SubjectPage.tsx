import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookCopy,
  BookOpen,
  ChevronRight,
  FileQuestion,
  FolderPlus,
  Layers,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react'
import { useApp, useProfile } from '../store'
import { confirmDialog, cx, EmptyState, Menu, MenuItem, Modal, ProgressBar, Ring, Segmented, SubjectGlyph } from '../components/ui'
import { SubjectEditor } from '../components/SubjectEditor'
import { MaterialCard } from '../components/MaterialCard'
import { QuestionRow } from '../components/QuestionRow'
import { createSection, createTopic, deleteSection, deleteSubject, deleteTopic } from '../lib/ops'
import { put } from '../lib/db'
import { touchSubject } from '../lib/learning'
import { isDue, masteryOf, pct } from '../lib/stats'
import { colorOf } from '../lib/palette'
import type { Section, Topic } from '../lib/types'

type NameReq = { kind: 'section' | 'topic'; mode: 'create' | 'rename'; sectionId?: string | null; target?: Section | Topic }

export default function SubjectPage() {
  const { id } = useParams()
  const profile = useProfile()
  const { data, dataLoaded, toast } = useApp()
  const navigate = useNavigate()
  const subject = data.subjects.find((s) => s.id === id)
  const [topicId, setTopicId] = useState<string | null>(null)
  const [tab, setTab] = useState<'materials' | 'questions'>('materials')
  const [editOpen, setEditOpen] = useState(false)
  const [nameReq, setNameReq] = useState<NameReq | null>(null)

  useEffect(() => {
    if (id) touchSubject(id)
  }, [id])

  const sections = data.sections.filter((s) => s.subjectId === id)
  const topics = data.topics.filter((t) => t.subjectId === id)
  const allQuestions = data.questions.filter((q) => q.subjectId === id)
  const allMaterials = data.materials.filter((m) => m.subjectId === id)
  const questions = topicId ? allQuestions.filter((q) => q.topicId === topicId) : allQuestions
  const materials = topicId ? allMaterials.filter((m) => m.topicId === topicId) : allMaterials
  const topic = topics.find((t) => t.id === topicId) ?? null
  const mastery = masteryOf(allQuestions, data.progress)
  const due = allQuestions.filter((q) => isDue(data.progress.get(q.id))).length

  const groups = useMemo(() => {
    const g: { section: Section | null; topics: Topic[] }[] = sections.map((s) => ({ section: s, topics: topics.filter((t) => t.sectionId === s.id) }))
    const loose = topics.filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId))
    if (loose.length || !sections.length) g.unshift({ section: null, topics: loose })
    return g
  }, [sections, topics])

  if (!subject) {
    if (!dataLoaded) return null
    return (
      <EmptyState
        title="Nie znaleziono przedmiotu"
        body="Mógł zostać usunięty."
        action={
          <Link className="btn btn-primary" to="/przedmioty">
            Wróć do przedmiotów
          </Link>
        }
      />
    )
  }
  const c = colorOf(subject.color)
  const scope = `subject=${subject.id}${topicId ? `&topic=${topicId}` : ''}`

  const topicMastery = (t: Topic) => masteryOf(allQuestions.filter((q) => q.topicId === t.id), data.progress)

  const removeTopic = async (t: Topic) => {
    const ok = await confirmDialog({
      title: `Usunąć temat „${t.name}”?`,
      body: 'Materiały i pytania z tego tematu zostaną w przedmiocie — będą po prostu bez przypisanego tematu.',
      confirmLabel: 'Usuń temat',
      danger: true,
    })
    if (!ok) return
    if (topicId === t.id) setTopicId(null)
    await deleteTopic(profile.id, t.id)
  }
  const removeSection = async (s: Section) => {
    const ok = await confirmDialog({
      title: `Usunąć dział „${s.name}”?`,
      body: 'Tematy z tego działu nie zostaną usunięte — trafią do grupy „Bez działu”.',
      confirmLabel: 'Usuń dział',
      danger: true,
    })
    if (ok) await deleteSection(profile.id, s.id)
  }

  return (
    <div>
      <Link to="/przedmioty" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={15} /> Przedmioty
      </Link>

      {/* header */}
      <section className="card anim-rise relative overflow-hidden p-6 sm:p-7">
        <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: c.hex }} />
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <SubjectGlyph subject={subject} size={60} />
            <div className="min-w-0">
              <div className="kicker">Przedmiot</div>
              <h1 className="display mt-1 text-[2rem] sm:text-[2.5rem]">{subject.name}</h1>
              <div className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-3">
                <span>{topics.length} tematów</span>
                <span>{allMaterials.length} materiałów</span>
                <span>{allQuestions.length} pytań</span>
                {due > 0 && <span className="font-semibold text-accent">{due} do powtórki</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Ring value={mastery} size={76} stroke={7} color={c.hex}>
              <span className="num text-sm font-bold">{pct(mastery)}</span>
            </Ring>
            <Menu
              trigger={(t) => (
                <button className="btn btn-outline btn-icon" onClick={t} aria-label="Opcje przedmiotu">
                  <MoreHorizontal size={18} />
                </button>
              )}
            >
              {(close) => (
                <>
                  <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), setEditOpen(true))}>
                    Edytuj nazwę, ikonę, kolor
                  </MenuItem>
                  <MenuItem
                    icon={<Trash2 size={15} />}
                    danger
                    onClick={async () => {
                      close()
                      const ok = await confirmDialog({
                        title: `Usunąć „${subject.name}”?`,
                        body: 'Usuniesz wszystkie materiały, pytania, tematy i postępy tego przedmiotu. Nie można tego cofnąć.',
                        confirmLabel: 'Usuń przedmiot',
                        danger: true,
                      })
                      if (!ok) return
                      await deleteSubject(profile.id, subject.id)
                      toast({ kind: 'info', title: 'Przedmiot usunięty' })
                      navigate('/przedmioty')
                    }}
                  >
                    Usuń przedmiot
                  </MenuItem>
                </>
              )}
            </Menu>
          </div>
        </div>

        {/* modes */}
        <div className="mt-6 grid grid-cols-2 gap-2 border-t border-line pt-5 sm:grid-cols-4">
          <ModeButton icon={<BookOpen size={17} />} label="Nauka" sub="materiały" disabled={!materials.length} onClick={() => navigate(`/materialy/${materials[0]?.id}`)} />
          <ModeButton icon={<Play size={17} />} label="Quiz" sub={topic ? topic.name : 'cały przedmiot'} disabled={!questions.length} onClick={() => navigate(`/sesja?mode=quiz&${scope}`)} primary />
          <ModeButton icon={<Timer size={17} />} label="Test" sub="wybierz liczbę pytań" disabled={!questions.length} onClick={() => navigate(`/cwicz?mode=test&${scope}`)} />
          <ModeButton icon={<RotateCcw size={17} />} label="Powtórka" sub={`${due} pytań`} disabled={!due} onClick={() => navigate(`/sesja?mode=review&subject=${subject.id}`)} />
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* structure */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="kicker !text-ink-2">Działy i tematy</h2>
            <div className="flex gap-1">
              <button className="btn btn-ghost btn-sm" onClick={() => setNameReq({ kind: 'section', mode: 'create' })} title="Nowy dział">
                <FolderPlus size={15} /> Dział
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setNameReq({ kind: 'topic', mode: 'create', sectionId: null })} title="Nowy temat">
                <Plus size={15} /> Temat
              </button>
            </div>
          </div>
          <div className="card-flat p-2">
            <button
              onClick={() => setTopicId(null)}
              className={cx('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold', !topicId ? 'bg-ink text-paper' : 'hover:bg-surface-2')}
            >
              <Layers size={16} /> Wszystkie tematy
              <span className="num ml-auto text-xs opacity-70">{allQuestions.length} pyt.</span>
            </button>
            {groups.map((g) => (
              <div key={g.section?.id ?? 'loose'} className="mt-2">
                {(g.section || sections.length > 0) && (
                  <div className="group flex items-center gap-1 px-3 pt-2 pb-1">
                    <span className="kicker flex-1 truncate">{g.section?.name ?? 'Bez działu'}</span>
                    {g.section && (
                      <Menu
                        trigger={(t) => (
                          <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={t} aria-label="Opcje działu">
                            <MoreHorizontal size={15} />
                          </button>
                        )}
                      >
                        {(close) => (
                          <>
                            <MenuItem icon={<Plus size={15} />} onClick={() => (close(), setNameReq({ kind: 'topic', mode: 'create', sectionId: g.section!.id }))}>
                              Dodaj temat
                            </MenuItem>
                            <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), setNameReq({ kind: 'section', mode: 'rename', target: g.section! }))}>
                              Zmień nazwę
                            </MenuItem>
                            <MenuItem icon={<Trash2 size={15} />} danger onClick={() => (close(), removeSection(g.section!))}>
                              Usuń dział
                            </MenuItem>
                          </>
                        )}
                      </Menu>
                    )}
                  </div>
                )}
                {g.topics.map((t) => {
                  const m = topicMastery(t)
                  return (
                    <div key={t.id} className={cx('group flex items-center rounded-xl', topicId === t.id ? 'bg-surface-2' : 'hover:bg-surface-2')}>
                      <button onClick={() => setTopicId(t.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: m === null ? 'var(--surface-3)' : c.hex, opacity: m === null ? 1 : 0.35 + (m ?? 0) * 0.65 }} />
                        <span className={cx('flex-1 truncate text-sm', topicId === t.id ? 'font-bold' : 'font-medium')}>{t.name}</span>
                        <span className="num text-xs text-ink-3">{pct(m)}</span>
                      </button>
                      <Menu
                        trigger={(tg) => (
                          <button className="btn btn-ghost btn-icon !h-7 !w-7 opacity-0 group-hover:opacity-100 focus:opacity-100 max-lg:opacity-60" onClick={tg} aria-label="Opcje tematu">
                            <MoreHorizontal size={15} />
                          </button>
                        )}
                      >
                        {(close) => (
                          <>
                            <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), setNameReq({ kind: 'topic', mode: 'rename', target: t }))}>
                              Zmień nazwę / dział
                            </MenuItem>
                            <MenuItem icon={<Trash2 size={15} />} danger onClick={() => (close(), removeTopic(t))}>
                              Usuń temat
                            </MenuItem>
                          </>
                        )}
                      </Menu>
                    </div>
                  )
                })}
                {g.topics.length === 0 && <p className="px-3 py-1.5 text-xs text-ink-3">{g.section ? 'Brak tematów w tym dziale.' : 'Dodaj pierwszy temat, np. „Fotosynteza”.'}</p>}
              </div>
            ))}
          </div>
        </aside>

        {/* content */}
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="kicker">{topic ? 'Temat' : 'Cały przedmiot'}</div>
              <h2 className="title mt-0.5 truncate text-xl">{topic?.name ?? subject.name}</h2>
              {topic && (
                <div className="mt-2 w-48">
                  <ProgressBar value={topicMastery(topic) ?? 0} color={c.hex} height={4} />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Segmented
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'materials', label: `Materiały ${materials.length}` },
                  { value: 'questions', label: `Pytania ${questions.length}` },
                ]}
              />
            </div>
          </div>

          {tab === 'materials' ? (
            <>
              <div className="mb-3 flex justify-end">
                <Link className="btn btn-primary btn-sm" to={`/materialy/nowy?${scope}`}>
                  <Plus size={15} /> Dodaj materiał
                </Link>
              </div>
              {materials.length ? (
                <div className="stagger grid gap-3 sm:grid-cols-2">
                  {materials.map((m) => (
                    <MaterialCard key={m.id} material={m} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<BookCopy size={22} />}
                  title="Brak materiałów"
                  body="Dodaj zdjęcia stron z podręcznika, plik PDF albo własną notatkę."
                  action={
                    <Link className="btn btn-primary" to={`/materialy/nowy?${scope}`}>
                      <Plus size={16} /> Dodaj materiał
                    </Link>
                  }
                />
              )}
            </>
          ) : (
            <>
              <div className="mb-3 flex justify-end gap-2">
                {questions.length > 0 && (
                  <Link className="btn btn-outline btn-sm" to={`/sesja?mode=quiz&${scope}`}>
                    <Play size={14} /> Quiz z {questions.length}
                  </Link>
                )}
                <Link className="btn btn-primary btn-sm" to={`/pytania/nowe?${scope}`}>
                  <Plus size={15} /> Dodaj pytanie
                </Link>
              </div>
              {questions.length ? (
                <div className="card-flat divide-y divide-line">
                  {questions.map((q) => (
                    <QuestionRow key={q.id} question={q} showSubject={false} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<FileQuestion size={22} />}
                  title="Brak pytań"
                  body="Napisz pytania na podstawie swoich materiałów. Na ich podstawie powstaną quizy, testy i powtórki."
                  action={
                    <Link className="btn btn-primary" to={`/pytania/nowe?${scope}`}>
                      <Plus size={16} /> Dodaj pytanie
                    </Link>
                  }
                />
              )}
            </>
          )}
        </section>
      </div>

      <SubjectEditor open={editOpen} onClose={() => setEditOpen(false)} subject={subject} />
      <NameModal
        req={nameReq}
        sections={sections}
        onClose={() => setNameReq(null)}
        onSubmit={async (name, sectionId) => {
          const r = nameReq!
          if (r.kind === 'section') {
            if (r.mode === 'create') await createSection(profile.id, subject.id, name, sections.length)
            else await put('sections', { ...(r.target as Section), name })
          } else {
            if (r.mode === 'create') {
              const t = await createTopic(profile.id, subject.id, sectionId, name, topics.length)
              setTopicId(t.id)
            } else await put('topics', { ...(r.target as Topic), name, sectionId })
          }
          setNameReq(null)
        }}
      />
    </div>
  )
}

function ModeButton({ icon, label, sub, onClick, disabled, primary }: { icon: React.ReactNode; label: string; sub: string; onClick: () => void; disabled?: boolean; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'group flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        primary ? 'border-ink bg-ink text-paper hover:bg-ink/90' : 'border-line hover:bg-surface-2',
      )}
    >
      <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', primary ? 'bg-paper/15' : 'bg-surface-2')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{label}</span>
        <span className={cx('block truncate text-xs', primary ? 'text-paper/70' : 'text-ink-3')}>{sub}</span>
      </span>
      <ChevronRight size={15} className="shrink-0 opacity-50" />
    </button>
  )
}

function NameModal({ req, sections, onClose, onSubmit }: { req: NameReq | null; sections: Section[]; onClose: () => void; onSubmit: (name: string, sectionId: string | null) => Promise<void> }) {
  const [name, setName] = useState('')
  const [sectionId, setSectionId] = useState<string | null>(null)
  useEffect(() => {
    if (!req) return
    setName(req.target?.name ?? '')
    setSectionId(req.kind === 'topic' ? (req.mode === 'rename' ? ((req.target as Topic).sectionId ?? null) : (req.sectionId ?? null)) : null)
  }, [req])
  const submit = async () => {
    if (!name.trim()) return
    await onSubmit(name.trim(), sectionId)
  }
  const what = req?.kind === 'section' ? 'dział' : 'temat'
  return (
    <Modal
      open={!!req}
      onClose={onClose}
      title={req?.mode === 'create' ? `Nowy ${what}` : `Edytuj ${what}`}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>
            Anuluj
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={!name.trim()}>
            Zapisz
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="label">Nazwa</label>
          <input
            className="input"
            autoFocus
            value={name}
            maxLength={80}
            placeholder={req?.kind === 'section' ? 'np. Dział 3. Genetyka' : 'np. Budowa DNA'}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>
        {req?.kind === 'topic' && sections.length > 0 && (
          <div>
            <label className="label">Dział</label>
            <select className="select" value={sectionId ?? ''} onChange={(e) => setSectionId(e.target.value || null)}>
              <option value="">Bez działu</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Modal>
  )
}
