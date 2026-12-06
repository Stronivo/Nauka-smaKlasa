import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileQuestion, Play, Plus, Search, Trash2 } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { confirmDialog, EmptyState, PageHeader, cx } from '../components/ui'
import { QuestionRow } from '../components/QuestionRow'
import { ScopePicker } from '../components/ScopePicker'
import { normalize, QUESTION_TYPE_SHORT } from '../lib/grading'
import { deleteQuestion } from '../lib/ops'
import type { QuestionType } from '../lib/types'

type Filter = 'all' | 'new' | 'hard' | 'learning' | 'mastered'

export default function Questions() {
  const profile = useProfile()
  const { data, toast } = useApp()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [topicId, setTopicId] = useState<string | null>(null)
  const [type, setType] = useState<'' | QuestionType>('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const list = useMemo(() => {
    const nq = normalize(q)
    return data.questions.filter((x) => {
      if (subjectId && x.subjectId !== subjectId) return false
      if (topicId && x.topicId !== topicId) return false
      if (type && x.type !== type) return false
      const p = data.progress.get(x.id)
      if (filter === 'new' && p?.attempts) return false
      if (filter === 'hard' && !(p?.attempts && p.box < 2)) return false
      if (filter === 'learning' && !(p?.attempts && p.box >= 2 && p.box < 4)) return false
      if (filter === 'mastered' && !(p && p.box >= 4)) return false
      if (nq && !normalize(x.prompt + ' ' + x.answers.join(' ') + ' ' + x.options.join(' ')).includes(nq)) return false
      return true
    })
  }, [data.questions, data.progress, q, subjectId, topicId, type, filter])

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const removeSelected = async () => {
    const ok = await confirmDialog({ title: `Usunąć ${selected.size} pytań?`, body: 'Zostaną usunięte razem z historią odpowiedzi. Tej operacji nie można cofnąć.', confirmLabel: 'Usuń', danger: true })
    if (!ok) return
    for (const id of selected) await deleteQuestion(profile.id, id)
    toast({ kind: 'info', title: `Usunięto ${selected.size} pytań` })
    setSelected(new Set())
  }

  return (
    <div>
      <PageHeader
        kicker="Bank pytań"
        title="Pytania"
        subtitle="Wszystkie Twoje pytania w jednym miejscu. Na ich podstawie powstają quizy, testy, powtórki i egzaminy."
        actions={
          <Link to="/pytania/nowe" className="btn btn-primary">
            <Plus size={17} /> Dodaj pytanie
          </Link>
        }
      />
      {data.questions.length === 0 ? (
        <EmptyState
          icon={<FileQuestion size={22} />}
          title="Nie masz jeszcze pytań"
          body="Otwórz materiał z podręcznika i napisz do niego pytania: ABCD, prawda/fałsz, otwarte, luki, dopasowywanie lub kolejność."
          action={
            <Link to="/pytania/nowe" className="btn btn-primary">
              <Plus size={16} /> Dodaj pierwsze pytanie
            </Link>
          }
        />
      ) : (
        <>
          <div className="anim-rise mb-4 grid gap-3 lg:grid-cols-[1fr_1fr_auto]">
            <div className="relative">
              <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
              <input className="input !pl-10" placeholder="Szukaj pytań…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ScopePicker compact subjectId={subjectId} topicId={topicId} onChange={(s, t) => (setSubjectId(s), setTopicId(t))} />
            <select className="select lg:!w-44" value={type} onChange={(e) => setType(e.target.value as QuestionType | '')}>
              <option value="">Każdy rodzaj</option>
              {Object.entries(QUESTION_TYPE_SHORT).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="scrollbar-none mb-4 flex gap-1.5 overflow-x-auto">
            {(
              [
                ['all', 'Wszystkie'],
                ['new', 'Nowe'],
                ['hard', 'Trudne'],
                ['learning', 'W trakcie'],
                ['mastered', 'Opanowane'],
              ] as [Filter, string][]
            ).map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={cx('chip h-8 cursor-pointer px-3', filter === k && '!bg-ink !text-paper')}>
                {l}
              </button>
            ))}
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="num text-ink-3">
              {list.length} z {data.questions.length} pytań
            </span>
            <div className="flex gap-2">
              {selected.size > 0 ? (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>
                    Odznacz ({selected.size})
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={() => navigate(`/sesja?mode=quiz&order=seq&ids=${[...selected].join(',')}`)}>
                    <Play size={14} /> Quiz z zaznaczonych
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={removeSelected}>
                    <Trash2 size={14} /> Usuń
                  </button>
                </>
              ) : (
                list.length > 0 && (
                  <button className="btn btn-outline btn-sm" onClick={() => navigate(`/sesja?mode=quiz&count=all&ids=${list.map((x) => x.id).join(',')}`)}>
                    <Play size={14} /> Quiz z widocznych
                  </button>
                )
              )}
            </div>
          </div>

          {list.length ? (
            <div className="card-flat divide-y divide-line overflow-hidden">
              {list.map((x) => (
                <div key={x.id} className="flex items-center">
                  <label className="flex cursor-pointer items-center self-stretch pl-4">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--ink)]" checked={selected.has(x.id)} onChange={() => toggle(x.id)} aria-label="Zaznacz pytanie" />
                  </label>
                  <div className="min-w-0 flex-1">
                    <QuestionRow question={x} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Brak pytań dla tych filtrów" />
          )}
        </>
      )}
    </div>
  )
}
