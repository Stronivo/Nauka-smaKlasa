import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpen, GraduationCap, Play, RotateCcw, Shuffle, Timer } from 'lucide-react'
import { useApp } from '../store'
import { cx, EmptyState, PageHeader } from '../components/ui'
import { ScopePicker } from '../components/ScopePicker'
import { isDue } from '../lib/stats'
import { COMPLETION_XP } from '../lib/learning'

type Mode = 'learn' | 'quiz' | 'test' | 'review' | 'exam'
const SIZES = [5, 10, 15, 20, 30, 50] as const

const MODES: { id: Mode; title: string; body: string; icon: typeof Play }[] = [
  { id: 'learn', title: 'Nauka', body: 'Przeglądaj materiały i notatki, oznaczaj opanowane sekcje.', icon: BookOpen },
  { id: 'quiz', title: 'Quiz', body: 'Pytania jedno po drugim, z podpowiedzią i drugą szansą.', icon: Play },
  { id: 'test', title: 'Test', body: 'Wybierz liczbę pytań. Jedna próba, wynik na końcu.', icon: Timer },
  { id: 'review', title: 'Powtórka', body: 'Pytania, z którymi miałeś kłopot — aż do opanowania.', icon: RotateCcw },
  { id: 'exam', title: 'Egzamin', body: 'Twoje zestawy egzaminacyjne z limitem czasu.', icon: GraduationCap },
]

export default function Practice() {
  const { data, settings } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) || 'quiz')
  const [subjectId, setSubjectId] = useState<string | null>(params.get('subject'))
  const [topicId, setTopicId] = useState<string | null>(params.get('topic'))
  const [size, setSize] = useState<number | 'all'>(settings.defaultTestSize)
  const [limit, setLimit] = useState(0)

  const pool = useMemo(
    () => data.questions.filter((q) => (!subjectId || q.subjectId === subjectId) && (!topicId || q.topicId === topicId)),
    [data.questions, subjectId, topicId],
  )
  const due = pool.filter((q) => isDue(data.progress.get(q.id))).length
  const materials = data.materials.filter((m) => (!subjectId || m.subjectId === subjectId) && (!topicId || m.topicId === topicId))

  const scope = () => {
    const p = new URLSearchParams()
    if (subjectId) p.set('subject', subjectId)
    if (topicId) p.set('topic', topicId)
    return p
  }

  const start = () => {
    const p = scope()
    if (mode === 'learn') {
      if (materials[0]) navigate(`/materialy/${materials[0].id}`)
      return
    }
    if (mode === 'exam') return navigate('/egzamin')
    p.set('mode', mode)
    if (mode === 'test') {
      p.set('count', String(size))
      if (limit) p.set('time', String(limit))
    }
    navigate(`/sesja?${p}`)
  }

  const count = mode === 'review' ? due : mode === 'test' ? (size === 'all' ? pool.length : Math.min(size, pool.length)) : Math.min(pool.length, 20)
  const disabled = mode === 'learn' ? !materials.length : mode === 'exam' ? false : mode === 'review' ? !due : !pool.length

  if (!data.questions.length && !data.materials.length) {
    return (
      <div>
        <PageHeader kicker="Tryby nauki" title="Ćwicz" />
        <EmptyState
          icon={<Play size={22} />}
          title="Najpierw dodaj materiały i pytania"
          body="Quizy, testy i powtórki działają na podstawie pytań, które sam przygotujesz z podręcznika."
          action={
            <>
              <Link className="btn btn-outline" to="/materialy/nowy">Dodaj materiał</Link>
              <Link className="btn btn-primary" to="/pytania/nowe">Dodaj pytanie</Link>
            </>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <PageHeader kicker="Tryby nauki" title="Ćwicz" subtitle="Wybierz tryb i zakres. Wszystko działa na Twoich pytaniach — także bez internetu." />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="stagger grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={cx(
                'card flex items-start gap-4 p-5 text-left transition-all',
                mode === m.id ? '!border-ink shadow-[0_0_0_1px_var(--ink)]' : 'hover:-translate-y-0.5',
                m.id === 'exam' && 'sm:col-span-2',
              )}
            >
              <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', mode === m.id ? 'bg-ink text-paper' : 'bg-surface-2 text-ink-2')}>
                <m.icon size={20} />
              </span>
              <div>
                <div className="title text-lg">{m.title}</div>
                <div className="mt-1 text-sm leading-relaxed text-ink-2">{m.body}</div>
                {m.id === 'review' && due > 0 && <div className="mt-2 text-xs font-bold text-accent">{due} pytań czeka</div>}
                {COMPLETION_XP[m.id] > 0 && <div className="mt-2 text-xs font-semibold text-ink-3">+{COMPLETION_XP[m.id]} XP za ukończenie</div>}
              </div>
            </button>
          ))}
        </div>

        <aside className="card h-fit p-6 lg:sticky lg:top-6">
          <div className="kicker mb-4">Zakres</div>
          <ScopePicker
            compact
            subjectId={subjectId}
            topicId={topicId}
            onChange={(s, t) => {
              setSubjectId(s)
              setTopicId(t)
            }}
          />
          {mode === 'test' && (
            <div className="mt-6">
              <div className="label">Liczba pytań</div>
              <div className="grid grid-cols-4 gap-1.5">
                {SIZES.map((n) => (
                  <button key={n} onClick={() => setSize(n)} disabled={n > pool.length && n !== SIZES[0]} className={cx('num rounded-xl border py-2 text-sm font-bold transition-colors disabled:opacity-30', size === n ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-surface-2')}>
                    {n}
                  </button>
                ))}
                <button onClick={() => setSize('all')} className={cx('col-span-2 rounded-xl border py-2 text-sm font-bold transition-colors', size === 'all' ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-surface-2')}>
                  Wszystkie ({pool.length})
                </button>
              </div>
              <div className="label mt-5">Limit czasu</div>
              <select className="select" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                <option value={0}>Bez limitu</option>
                {[5, 10, 15, 20, 30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} minut
                  </option>
                ))}
              </select>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
                <Shuffle size={13} /> Pytania są losowane z wybranego zakresu.
              </p>
            </div>
          )}
          <div className="mt-6 rounded-2xl bg-surface-2 px-4 py-3 text-sm">
            {mode === 'learn' ? (
              <span>
                <b className="num">{materials.length}</b> materiałów w zakresie
              </span>
            ) : mode === 'exam' ? (
              <span>
                <b className="num">{data.examSets.length}</b> zestawów egzaminacyjnych
              </span>
            ) : (
              <span>
                <b className="num">{count}</b> {mode === 'review' ? 'pytań do powtórki' : 'pytań w sesji'} · w puli {pool.length}
              </span>
            )}
          </div>
          {mode === 'learn' && materials.length > 1 && (
            <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-line">
              {materials.map((m) => (
                <Link key={m.id} to={`/materialy/${m.id}`} className="block truncate border-b border-line px-3 py-2 text-sm font-medium last:border-0 hover:bg-surface-2">
                  {m.title}
                </Link>
              ))}
            </div>
          )}
          <button className="btn btn-primary btn-lg mt-5 w-full" onClick={start} disabled={disabled}>
            <Play size={17} fill="currentColor" /> {mode === 'learn' ? 'Otwórz materiał' : mode === 'exam' ? 'Przejdź do egzaminów' : 'Start'}
          </button>
          {disabled && mode !== 'learn' && (
            <p className="mt-2 text-center text-xs text-ink-3">{mode === 'review' ? 'Brak pytań do powtórki w tym zakresie.' : 'Brak pytań w tym zakresie.'}</p>
          )}
        </aside>
      </div>
    </div>
  )
}
